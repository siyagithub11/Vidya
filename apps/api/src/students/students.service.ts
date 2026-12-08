import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { className, parseClass, parseDate, parseGender, parsePhone, parseYesNo, type Prisma } from '@vidya/db';
import { AuditService } from '../audit/audit.service';
import { AttendanceService } from '../attendance/attendance.service';
import type { AuthUser } from '../common/decorators';
import { assertOpen, currentSession } from '../common/session';
import { PrismaService } from '../prisma/prisma.service';

type Tx = Prisma.TransactionClient;

/** One row from the Excel file, after the person matched columns. All text, as typed in the sheet. */
export interface RawRow {
  admissionNo?: string;
  name?: string;
  class?: string;
  section?: string;
  dob?: string;
  gender?: string;
  guardianName?: string;
  guardianPhone?: string;
  address?: string;
  rte?: string;
  transport?: string;
}

interface CheckedRow {
  row: number; // row number in the sheet (header is row 1)
  name: string;
  cls: string;
  issues: string[];
  data?: {
    admissionNo: string | null;
    name: string;
    classSectionId: string;
    dob: Date;
    gender: 'MALE' | 'FEMALE' | 'OTHER' | null;
    guardianName: string | null;
    guardianPhone: string;
    address: string | null;
    rte: boolean;
    transport: boolean;
  };
}

export interface StudentInput {
  name: string;
  admissionNo?: string;
  classSectionId: string;
  dob?: Date | null;
  gender?: 'MALE' | 'FEMALE' | 'OTHER' | null;
  guardianName?: string | null;
  guardianPhone?: string | null;
  address?: string | null;
  rte?: boolean;
  transport?: boolean;
  admittedOn?: Date | null;
}

const UNDO_DAYS = 7;

@Injectable()
export class StudentsService {
  constructor(private prisma: PrismaService, private audit: AuditService, private attendance: AttendanceService) {}

  // ───────────── List and profile ─────────────

  async list(schoolId: string, q: { q?: string; classId?: string; status: 'ACTIVE' | 'LEFT'; rte?: boolean; page: number; pageSize: number }) {
    const session = await currentSession(this.prisma, schoolId);
    const search = q.q?.trim();
    const digits = search?.replace(/\D/g, '') ?? '';
    const where: Prisma.StudentWhereInput = {
      schoolId,
      status: q.status,
      ...(q.rte ? { rte: true } : {}),
      ...(q.status === 'ACTIVE' ? { enrollments: { some: { sessionId: session.id, ...(q.classId ? { classSectionId: q.classId } : {}) } } } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { admissionNo: { startsWith: search, mode: 'insensitive' } },
              ...(digits.length >= 4 ? [{ guardianPhone: { contains: digits } }] : []),
              { guardianName: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.student.count({ where }),
      this.prisma.student.findMany({
        where,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        select: {
          id: true, admissionNo: true, name: true, guardianName: true, guardianPhone: true, rte: true, status: true, dob: true,
          enrollments: { where: { sessionId: session.id }, select: { classSection: { select: { grade: true, section: true } } } },
        },
      }),
    ]);
    return {
      total,
      page: q.page,
      pageSize: q.pageSize,
      items: rows.map((r) => {
        const c = r.enrollments[0]?.classSection;
        return {
          id: r.id, admissionNo: r.admissionNo, name: r.name, guardianName: r.guardianName, guardianPhone: r.guardianPhone,
          rte: r.rte, status: r.status, dobMissing: !r.dob, cls: c ? className(c.grade, c.section) : null,
        };
      }),
    };
  }

  async stats(schoolId: string) {
    const session = await currentSession(this.prisma, schoolId);
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const [active, joined, left, rte, noDob] = await Promise.all([
      this.prisma.student.count({ where: { schoolId, status: 'ACTIVE' } }),
      this.prisma.student.count({ where: { schoolId, status: 'ACTIVE', createdAt: { gte: monthStart } } }),
      this.prisma.student.count({ where: { schoolId, status: 'LEFT', leftOn: { gte: session.startsOn } } }),
      this.prisma.student.count({ where: { schoolId, status: 'ACTIVE', rte: true } }),
      this.prisma.student.count({ where: { schoolId, status: 'ACTIVE', dob: null } }),
    ]);
    return { session: session.name, active, joinedThisMonth: joined, leftThisSession: left, rte, dobMissing: noDob };
  }

  async get(me: AuthUser, id: string) {
    const s = await this.prisma.student.findFirst({
      where: { id, schoolId: me.schoolId },
      include: {
        importBatch: { select: { fileName: true, createdAt: true } },
        enrollments: {
          orderBy: { session: { startsOn: 'desc' } },
          select: {
            id: true,
            rollNo: true,
            session: { select: { id: true, name: true, status: true, isCurrent: true } },
            classSection: { select: { id: true, grade: true, section: true, classTeacher: { select: { name: true } } } },
          },
        },
      },
    });
    if (!s) throw new NotFoundException('Student not found');
    const siblings = s.guardianPhone
      ? await this.prisma.student.findMany({
          where: { schoolId: me.schoolId, guardianPhone: s.guardianPhone, id: { not: s.id }, status: 'ACTIVE' },
          select: { id: true, name: true, enrollments: { where: { session: { isCurrent: true } }, select: { classSection: { select: { grade: true, section: true } } } } },
        })
      : [];
    // Fees per school year for the history table.
    const money = await this.prisma.invoice.groupBy({
      by: ['sessionId'],
      where: { studentId: s.id, status: { not: 'WAIVED' } },
      _sum: { totalPaise: true, paidPaise: true },
    });
    // The design asks that every view of a student's full record is kept in the audit log.
    await this.audit.log({ schoolId: me.schoolId, actorId: me.id, action: 'student.view', entity: 'Student', entityId: s.id, summary: `${me.name} opened the record of ${s.name}` });
    return {
      ...s,
      history: s.enrollments.map((e) => ({
        id: e.id,
        session: e.session,
        cls: className(e.classSection.grade, e.classSection.section),
        classSectionId: e.classSection.id,
        classTeacher: e.classSection.classTeacher?.name ?? null,
        rollNo: e.rollNo,
        billedPaise: money.find((m) => m.sessionId === e.session.id)?._sum.totalPaise ?? 0,
        paidPaise: money.find((m) => m.sessionId === e.session.id)?._sum.paidPaise ?? 0,
      })),
      enrollments: undefined,
      siblings: siblings.map((x) => ({
        id: x.id,
        name: x.name,
        cls: x.enrollments[0] ? className(x.enrollments[0].classSection.grade, x.enrollments[0].classSection.section) : null,
      })),
      // Accountants do not see attendance (design: roles table).
      attendance: me.role === 'ACCOUNTANT' ? null : await this.attendance.forStudent(me.schoolId, s.id),
    };
  }

  // ───────────── Add and edit ─────────────

  /** Next free numeric admission numbers. Existing non-numeric numbers (e.g. "2019/0412") are left alone. */
  private async nextAdmissionNos(tx: Tx, schoolId: string, n: number): Promise<string[]> {
    const r = await tx.$queryRaw<{ max: bigint | null }[]>`
      SELECT MAX(admission_no::bigint) AS max FROM students
      WHERE school_id = ${schoolId} AND admission_no ~ '^[0-9]{1,15}$'`;
    const start = Number(r[0]?.max ?? 1000n) + 1;
    return Array.from({ length: n }, (_, i) => String(start + i));
  }

  private async classInCurrentSession(tx: Tx, schoolId: string, classSectionId: string) {
    const session = await currentSession(tx, schoolId);
    assertOpen(session);
    const cls = await tx.classSection.findFirst({ where: { id: classSectionId, schoolId, sessionId: session.id } });
    if (!cls) throw new BadRequestException('Pick a class from this session');
    return { session, cls };
  }

  async create(me: AuthUser, d: StudentInput) {
    return this.prisma.$transaction((tx) => this.createIn(tx, me, d));
  }

  /** Add a student and their class for this session, inside the caller's transaction (also used by admissions). */
  async createIn(tx: Tx, me: AuthUser, d: StudentInput) {
    {
      const { session, cls } = await this.classInCurrentSession(tx, me.schoolId, d.classSectionId);
      const admissionNo = d.admissionNo?.trim() || (await this.nextAdmissionNos(tx, me.schoolId, 1))[0];
      if (await tx.student.findFirst({ where: { schoolId: me.schoolId, admissionNo } })) {
        throw new ConflictException(`Admission number ${admissionNo} is already used`);
      }
      const s = await tx.student.create({
        data: {
          schoolId: me.schoolId, admissionNo, name: d.name, dob: d.dob ?? null, gender: d.gender ?? null,
          guardianName: d.guardianName ?? null, guardianPhone: d.guardianPhone ?? null, address: d.address ?? null,
          rte: d.rte ?? false, transport: d.transport ?? false, admittedOn: d.admittedOn ?? new Date(),
        },
      });
      await tx.enrollment.create({ data: { schoolId: me.schoolId, studentId: s.id, sessionId: session.id, classSectionId: cls.id } });
      await this.audit.log(
        { schoolId: me.schoolId, actorId: me.id, action: 'student.create', entity: 'Student', entityId: s.id, summary: `${me.name} added ${s.name} to ${className(cls.grade, cls.section)} (adm. no. ${admissionNo})` },
        tx,
      );
      return s;
    }
  }

  async update(me: AuthUser, id: string, d: Partial<StudentInput>) {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.student.findFirst({ where: { id, schoolId: me.schoolId } });
      if (!before) throw new NotFoundException('Student not found');
      const { classSectionId, ...fields } = d;
      if (fields.admissionNo && fields.admissionNo !== before.admissionNo) {
        if (await tx.student.findFirst({ where: { schoolId: me.schoolId, admissionNo: fields.admissionNo } })) {
          throw new ConflictException(`Admission number ${fields.admissionNo} is already used`);
        }
      }
      const after = await tx.student.update({ where: { id }, data: fields });
      const changed = (Object.keys(fields) as (keyof typeof fields)[]).filter(
        (k) => JSON.stringify(before[k as keyof typeof before]) !== JSON.stringify(after[k as keyof typeof after]),
      );

      if (classSectionId) {
        const { session, cls } = await this.classInCurrentSession(tx, me.schoolId, classSectionId);
        const enr = await tx.enrollment.findUnique({ where: { studentId_sessionId: { studentId: id, sessionId: session.id } }, include: { classSection: true } });
        if (!enr) {
          await tx.enrollment.create({ data: { schoolId: me.schoolId, studentId: id, sessionId: session.id, classSectionId } });
          changed.push('class' as never);
        } else if (enr.classSectionId !== classSectionId) {
          await tx.enrollment.update({ where: { id: enr.id }, data: { classSectionId, rollNo: null } }); // the old roll number belongs to the old class
          await this.audit.log(
            { schoolId: me.schoolId, actorId: me.id, action: 'student.move', entity: 'Student', entityId: id, summary: `${me.name} moved ${after.name} from ${className(enr.classSection.grade, enr.classSection.section)} to ${className(cls.grade, cls.section)}` },
            tx,
          );
        }
      }
      if (changed.length) {
        const pick = (o: Record<string, unknown>) => Object.fromEntries(changed.map((k) => [k, o[k as string] ?? null]));
        await this.audit.log(
          {
            schoolId: me.schoolId, actorId: me.id, action: 'student.update', entity: 'Student', entityId: id,
            summary: `${me.name} changed ${after.name}: ${changed.join(', ')}`,
            before: pick(before) as Prisma.InputJsonValue, after: pick(after) as Prisma.InputJsonValue,
          },
          tx,
        );
      }
      return after;
    });
  }

  // ───────────── Excel import ─────────────

  private async check(tx: Tx, schoolId: string, rows: RawRow[]) {
    const session = await currentSession(tx, schoolId);
    assertOpen(session);
    const classes = await tx.classSection.findMany({ where: { sessionId: session.id }, select: { id: true, grade: true, section: true } });
    const admNos = rows.map((r) => r.admissionNo?.trim()).filter((x): x is string => !!x);
    const taken = new Set(
      (await tx.student.findMany({ where: { schoolId, admissionNo: { in: admNos } }, select: { admissionNo: true } })).map((s) => s.admissionNo),
    );
    const phones = rows.map((r) => parsePhone(r.guardianPhone)).filter((x): x is string => !!x);
    const existing = await tx.student.findMany({
      where: { schoolId, guardianPhone: { in: phones } },
      select: { name: true, guardianPhone: true },
    });
    const existingKey = new Set(existing.map((e) => `${e.name.trim().toLowerCase()}|${e.guardianPhone}`));
    const seenAdm = new Map<string, number>();

    const out: CheckedRow[] = rows.map((r, i) => {
      const row = i + 2;
      const issues: string[] = [];
      const name = (r.name ?? '').replace(/\s+/g, ' ').trim();
      if (name.length < 2) issues.push('Name missing');

      let classSectionId: string | undefined;
      const pc = parseClass(r.class ?? '', r.section);
      const clsText = [r.class, r.section].filter(Boolean).join(' ').trim();
      if (!clsText) issues.push('Class missing');
      else if (!pc) issues.push(`Class not understood (“${clsText}”)`);
      else {
        const same = classes.filter((c) => c.grade === pc.grade);
        const hit = pc.section ? same.find((c) => c.section === pc.section) : same.length === 1 ? same[0] : undefined;
        if (hit) classSectionId = hit.id;
        else if (!pc.section && same.length > 1) issues.push(`Section missing for ${pc.grade} (“${clsText}”)`);
        else issues.push(`Class not found (“${clsText}”)`);
      }

      const dob = parseDate(r.dob);
      if (!r.dob) issues.push('Date of birth missing');
      else if (!dob) issues.push(`Date of birth not understood (“${r.dob}”)`);
      else if (dob.getUTCFullYear() < 1990 || dob > new Date()) issues.push(`Date of birth looks wrong (“${r.dob}”)`);

      const guardianPhone = parsePhone(r.guardianPhone);
      if (!r.guardianPhone) issues.push('Parent phone missing');
      else if (!guardianPhone) issues.push(`Parent phone is not a 10-digit mobile (“${r.guardianPhone}”)`);

      const adm = r.admissionNo?.trim() || null;
      if (adm) {
        if (taken.has(adm)) issues.push(`Admission no. ${adm} is already in Vidya`);
        else if (seenAdm.has(adm)) issues.push(`Admission no. ${adm} is also on row ${seenAdm.get(adm)}`);
        else seenAdm.set(adm, row);
      }
      if (name && guardianPhone && existingKey.has(`${name.toLowerCase()}|${guardianPhone}`)) {
        issues.push('Already in Vidya (same name and parent phone)');
      }

      const cls = pc ? (pc.section ? className(pc.grade, pc.section) : pc.grade) : clsText;
      if (issues.length || !classSectionId || !dob || !guardianPhone) return { row, name: name || '(no name)', cls, issues };
      return {
        row, name, cls, issues,
        data: {
          admissionNo: adm, name, classSectionId, dob, gender: parseGender(r.gender),
          guardianName: r.guardianName?.trim() || null, guardianPhone, address: r.address?.trim() || null, rte: parseYesNo(r.rte), transport: parseYesNo(r.transport),
        },
      };
    });

    const ok = out.filter((r) => r.data);
    const byPhone = new Map<string, number>();
    for (const r of ok) byPhone.set(r.data!.guardianPhone, (byPhone.get(r.data!.guardianPhone) ?? 0) + 1);
    const siblingFamilies = [...byPhone.values()].filter((n) => n > 1).length;
    return { session, rows: out, ready: ok.length, needFix: out.length - ok.length, siblingFamilies };
  }

  /** Dry run: nothing is saved. Shows what would be imported and which rows need a fix. */
  async importCheck(schoolId: string, rows: RawRow[]) {
    const r = await this.check(this.prisma, schoolId, rows);
    return {
      total: rows.length,
      ready: r.ready,
      needFix: r.needFix,
      siblingFamilies: r.siblingFamilies,
      problems: r.rows.filter((x) => !x.data).map(({ row, name, cls, issues }) => ({ row, name, cls, issues })),
    };
  }

  /** Saves every good row in one go (all or nothing). Rows with problems are skipped and listed. */
  async importCommit(me: AuthUser, fileName: string, rows: RawRow[]) {
    return this.prisma.$transaction(
      async (tx) => {
        const r = await this.check(tx, me.schoolId, rows);
        const good = r.rows.filter((x) => x.data).map((x) => x.data!);
        if (!good.length) throw new BadRequestException('No row is ready to import. Fix the rows and try again.');
        const autoNos = await this.nextAdmissionNos(tx, me.schoolId, good.filter((g) => !g.admissionNo).length);
        const batch = await tx.importBatch.create({
          data: { schoolId: me.schoolId, actorId: me.id, fileName, rows: rows.length, imported: good.length },
        });
        let k = 0;
        const withNo = good.map((g) => ({ ...g, admissionNo: g.admissionNo ?? autoNos[k++] }));
        const created = await tx.student.createManyAndReturn({
          data: withNo.map((g) => ({
            schoolId: me.schoolId, admissionNo: g.admissionNo, name: g.name, dob: g.dob, gender: g.gender,
            guardianName: g.guardianName, guardianPhone: g.guardianPhone, address: g.address, rte: g.rte, transport: g.transport,
            admittedOn: r.session.startsOn, importBatchId: batch.id,
          })),
          select: { id: true, admissionNo: true },
        });
        // Match each new student to its class by admission number (unique per school).
        const classByAdm = new Map(withNo.map((g) => [g.admissionNo, g.classSectionId]));
        await tx.enrollment.createMany({
          data: created.map((s) => ({ schoolId: me.schoolId, studentId: s.id, sessionId: r.session.id, classSectionId: classByAdm.get(s.admissionNo)! })),
        });
        await this.audit.log(
          {
            schoolId: me.schoolId, actorId: me.id, action: 'student.import', entity: 'ImportBatch', entityId: batch.id,
            summary: `${me.name} imported ${good.length} students from “${fileName}” (${r.needFix} rows kept aside)`,
          },
          tx,
        );
        return {
          batchId: batch.id,
          imported: good.length,
          needFix: r.needFix,
          problems: r.rows.filter((x) => !x.data).map(({ row, name, cls, issues }) => ({ row, name, cls, issues })),
        };
      },
      { timeout: 120_000, maxWait: 10_000 },
    );
  }

  async imports(schoolId: string) {
    const rows = await this.prisma.importBatch.findMany({
      where: { schoolId },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: { id: true, fileName: true, rows: true, imported: true, createdAt: true, undoneAt: true, actor: { select: { name: true } } },
    });
    const cutoff = Date.now() - UNDO_DAYS * 86400000;
    return rows.map((r) => ({ ...r, canUndo: !r.undoneAt && r.createdAt.getTime() > cutoff }));
  }

  /** Remove every student an import created. Allowed for 7 days, and only if no fee was billed or paid for them. */
  async undoImport(me: AuthUser, batchId: string) {
    return this.prisma.$transaction(
      async (tx) => {
        const b = await tx.importBatch.findFirst({ where: { id: batchId, schoolId: me.schoolId } });
        if (!b) throw new NotFoundException('Import not found');
        if (b.undoneAt) throw new BadRequestException('This import was already undone');
        if (Date.now() - b.createdAt.getTime() > UNDO_DAYS * 86400000) {
          throw new ForbiddenException(`Imports can be undone for ${UNDO_DAYS} days only. Remove students one by one instead.`);
        }
        const ids = (await tx.student.findMany({ where: { importBatchId: b.id }, select: { id: true } })).map((s) => s.id);
        const [inv, pay, att] = await Promise.all([
          tx.invoice.count({ where: { studentId: { in: ids } } }),
          tx.payment.count({ where: { studentId: { in: ids } } }),
          tx.attendanceMark.count({ where: { studentId: { in: ids } } }),
        ]);
        if (inv || pay) throw new ForbiddenException('Fees are already billed or paid for some of these students, so this import cannot be undone.');
        if (att) throw new ForbiddenException('Attendance is already taken for some of these students, so this import cannot be undone.');
        await tx.enrollment.deleteMany({ where: { studentId: { in: ids } } });
        await tx.student.deleteMany({ where: { id: { in: ids } } });
        await tx.importBatch.update({ where: { id: b.id }, data: { undoneAt: new Date() } });
        await this.audit.log(
          { schoolId: me.schoolId, actorId: me.id, action: 'student.import_undo', entity: 'ImportBatch', entityId: b.id, summary: `${me.name} undid the import “${b.fileName}” (${ids.length} students removed)` },
          tx,
        );
        return { removed: ids.length };
      },
      { timeout: 60_000 },
    );
  }
}
