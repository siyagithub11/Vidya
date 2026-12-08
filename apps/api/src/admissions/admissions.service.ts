import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { className, GRADES, gradeLabel, monthKey, Prisma } from '@vidya/db';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/decorators';
import { assertOpen, currentSession } from '../common/session';
import { PrismaService } from '../prisma/prisma.service';
import { indiaToday } from '../fees/billing';
import { FeesService } from '../fees/fees.service';
import { StudentsService } from '../students/students.service';

type Tx = Prisma.TransactionClient;
export type Stage = 'ENQUIRY' | 'VISIT' | 'FORM' | 'ADMITTED' | 'NOT_JOINING';
export const DOCS = ['birth', 'address', 'photo', 'aadhaar'] as const;
export type Docs = Partial<Record<(typeof DOCS)[number], boolean>>;

export interface AdmissionInput {
  childName: string;
  dob?: Date | null;
  gender?: 'MALE' | 'FEMALE' | 'OTHER' | null;
  grade: string;
  rte?: boolean;
  transport?: boolean;
  guardianName?: string | null;
  motherName?: string | null;
  phone: string;
  address?: string | null;
  previousSchool?: string | null;
  source?: string | null;
  notes?: string | null;
  status?: 'ENQUIRY' | 'VISIT' | 'FORM';
  visitOn?: Date | null;
  documents?: Docs;
}
export interface AdmitInput { classSectionId: string; admissionNo?: string }

/** Enquiries nobody has moved or called for this long show up as "not called". */
const STALE_DAYS = 2;
const stageLabel: Record<Stage, string> = { ENQUIRY: 'Enquiry', VISIT: 'Visit booked', FORM: 'Form filled', ADMITTED: 'Admitted', NOT_JOINING: 'Not joining' };

@Injectable()
export class AdmissionsService {
  constructor(private prisma: PrismaService, private audit: AuditService, private students: StudentsService, private fees: FeesService) {}

  private staleBefore() {
    return new Date(Date.now() - STALE_DAYS * 86400000);
  }

  // ───────────── Board ─────────────

  async board(schoolId: string, q: { q?: string; grade?: string }) {
    const session = await currentSession(this.prisma, schoolId);
    const t = q.q?.trim();
    const digits = t?.replace(/\D/g, '') ?? '';
    const where: Prisma.AdmissionWhereInput = {
      schoolId, sessionId: session.id,
      ...(q.grade ? { grade: q.grade } : {}),
      ...(t ? { OR: [{ childName: { contains: t, mode: 'insensitive' } }, { guardianName: { contains: t, mode: 'insensitive' } }, ...(digits.length >= 4 ? [{ phone: { contains: digits } }] : [])] } : {}),
    };
    const [rows, byGrade, strength] = await Promise.all([
      this.prisma.admission.findMany({
        where,
        orderBy: [{ touchedAt: 'desc' }],
        take: 400,
        select: {
          id: true, childName: true, grade: true, rte: true, guardianName: true, phone: true, status: true, visitOn: true, touchedAt: true, createdAt: true, documents: true,
          student: { select: { id: true, admissionNo: true } },
        },
      }),
      this.prisma.admission.groupBy({ by: ['grade', 'status'], where: { schoolId, sessionId: session.id }, _count: true }),
      this.prisma.$queryRaw<{ grade: string; n: bigint }[]>`
        SELECT c.grade, COUNT(*) AS n FROM enrollments e
        JOIN class_sections c ON c.id = e.class_section_id
        JOIN students s ON s.id = e.student_id
        WHERE e.session_id = ${session.id} AND s.status = 'ACTIVE' GROUP BY c.grade`,
    ]);
    const stale = this.staleBefore();
    const items = rows.map((r) => ({
      ...r,
      documents: r.documents as Docs,
      stale: r.status === 'ENQUIRY' && r.touchedAt < stale,
    }));
    const counts = Object.fromEntries((Object.keys(stageLabel) as Stage[]).map((s) => [s, items.filter((i) => i.status === s).length])) as Record<Stage, number>;
    const grades = GRADES.filter((g) => byGrade.some((b) => b.grade === g) || strength.some((s) => s.grade === g)).map((g) => ({
      grade: g,
      label: gradeLabel(g),
      open: byGrade.filter((b) => b.grade === g && ['ENQUIRY', 'VISIT', 'FORM'].includes(b.status)).reduce((a, b) => a + b._count, 0),
      admitted: byGrade.find((b) => b.grade === g && b.status === 'ADMITTED')?._count ?? 0,
      students: Number(strength.find((s) => s.grade === g)?.n ?? 0),
    }));
    return { session: { name: session.name, status: session.status }, counts, staleCount: items.filter((i) => i.stale).length, staleDays: STALE_DAYS, grades, items };
  }

  /** Active students who share this parent phone: the form shows "This number is already with us". */
  async family(schoolId: string, phone: string) {
    const rows = await this.prisma.student.findMany({
      where: { schoolId, status: 'ACTIVE', guardianPhone: phone },
      select: { id: true, name: true, guardianName: true, address: true, enrollments: { where: { session: { isCurrent: true } }, select: { classSection: { select: { grade: true, section: true } } } } },
      orderBy: { name: 'asc' },
    });
    return {
      students: rows.map((r) => ({ id: r.id, name: r.name, guardianName: r.guardianName, address: r.address, cls: r.enrollments[0] ? className(r.enrollments[0].classSection.grade, r.enrollments[0].classSection.section) : null })),
    };
  }

  preview(schoolId: string, d: { grade: string; rte: boolean; transport: boolean; phone?: string }) {
    return this.fees.previewFirstBill(schoolId, d);
  }

  // ───────────── One admission ─────────────

  async get(schoolId: string, id: string) {
    const a = await this.prisma.admission.findFirst({
      where: { id, schoolId },
      include: { createdBy: { select: { name: true } }, student: { select: { id: true, admissionNo: true, enrollments: { where: { session: { isCurrent: true } }, select: { classSection: { select: { grade: true, section: true } } } } } } },
    });
    if (!a) throw new NotFoundException('Admission not found');
    const history = await this.prisma.auditLog.findMany({
      where: { schoolId, entity: 'Admission', entityId: id },
      orderBy: { at: 'desc' },
      take: 30,
      select: { id: true, summary: true, at: true },
    });
    const e = a.student?.enrollments[0]?.classSection;
    return { ...a, documents: a.documents as Docs, student: a.student ? { id: a.student.id, admissionNo: a.student.admissionNo, cls: e ? className(e.grade, e.section) : null } : null, history };
  }

  /** New enquiry or form. With `admit`, the child is admitted at once (form filled at the counter). */
  async create(me: AuthUser, d: AdmissionInput, admit?: AdmitInput) {
    return this.prisma.$transaction(
      async (tx) => {
        const session = await currentSession(tx, me.schoolId);
        assertOpen(session);
        const a = await tx.admission.create({
          data: {
            schoolId: me.schoolId, sessionId: session.id, createdById: me.id,
            childName: d.childName, dob: d.dob ?? null, gender: d.gender ?? null, grade: d.grade, rte: d.rte ?? false, transport: d.transport ?? false,
            guardianName: d.guardianName ?? null, motherName: d.motherName ?? null, phone: d.phone, address: d.address ?? null,
            previousSchool: d.previousSchool ?? null, source: d.source ?? null, notes: d.notes ?? null,
            status: d.status ?? 'ENQUIRY', visitOn: d.visitOn ?? null, documents: (d.documents ?? {}) as Prisma.InputJsonValue,
          },
        });
        await this.audit.log(
          { schoolId: me.schoolId, actorId: me.id, action: 'admission.create', entity: 'Admission', entityId: a.id, summary: `${me.name} added ${stageLabel[a.status].toLowerCase()} for ${a.childName} (${gradeLabel(a.grade)}), parent ${a.phone}` },
          tx,
        );
        if (!admit) return { id: a.id };
        return { id: a.id, ...(await this.admitIn(tx, me, a.id, admit)) };
      },
      { timeout: 60_000, maxWait: 10_000 },
    );
  }

  async update(me: AuthUser, id: string, d: Partial<Omit<AdmissionInput, 'status'>> & { status?: 'ENQUIRY' | 'VISIT' | 'FORM' | 'NOT_JOINING'; closedReason?: string | null; touched?: boolean }) {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.admission.findFirst({ where: { id, schoolId: me.schoolId }, include: { session: true } });
      if (!before) throw new NotFoundException('Admission not found');
      assertOpen(before.session);
      if (before.status === 'ADMITTED') throw new BadRequestException('This child is already admitted. Change details on the student’s profile.');
      if (d.status === 'NOT_JOINING' && !d.closedReason?.trim()) throw new BadRequestException('Write why the family is not joining');
      const { touched, documents, ...fields } = d;
      const after = await tx.admission.update({
        where: { id },
        data: {
          ...fields,
          ...(documents ? { documents: { ...(before.documents as Docs), ...documents } as Prisma.InputJsonValue } : {}),
          ...(d.status && d.status !== 'NOT_JOINING' ? { closedReason: null } : {}),
          touchedAt: new Date(),
        },
      });
      const notes: string[] = [];
      const day = (x: Date) => x.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
      const moved = !!d.status && d.status !== before.status;
      if (moved) {
        const extra = after.status === 'NOT_JOINING' && after.closedReason ? ` (${after.closedReason})` : after.status === 'VISIT' && after.visitOn ? ` on ${day(after.visitOn)}` : '';
        notes.push(`moved ${after.childName} from ${stageLabel[before.status]} to ${stageLabel[after.status]}${extra}`);
      }
      const changed = Object.keys(fields).filter((k) => !['status', 'closedReason', ...(moved ? ['visitOn'] : [])].includes(k) && JSON.stringify(before[k as keyof typeof before]) !== JSON.stringify(after[k as keyof typeof after]));
      if (changed.length) notes.push(`changed ${after.childName}: ${changed.join(', ')}`);
      if (documents) {
        const got = DOCS.filter((k) => (after.documents as Docs)[k] && !(before.documents as Docs)[k]);
        if (got.length) notes.push(`got ${got.join(', ')} for ${after.childName}`);
      }
      if (touched && !notes.length) notes.push(`called the family of ${after.childName}`);
      if (notes.length) {
        await this.audit.log({ schoolId: me.schoolId, actorId: me.id, action: 'admission.update', entity: 'Admission', entityId: id, summary: `${me.name} ${notes.join('; ')}` }, tx);
      }
      return { ok: true };
    });
  }

  async admit(me: AuthUser, id: string, d: AdmitInput) {
    return this.prisma.$transaction((tx) => this.admitIn(tx, me, id, d), { timeout: 60_000, maxWait: 10_000 });
  }

  /**
   * Admission → Student + class for this session + bills up to this month (admission fee on the first bill).
   * Date of birth is required here: UDISE+ needs it for every student.
   */
  private async admitIn(tx: Tx, me: AuthUser, id: string, d: AdmitInput) {
    // Lock the row so two clicks cannot make two students.
    await tx.$executeRaw`SELECT id FROM admissions WHERE id = ${id} FOR UPDATE`;
    const a = await tx.admission.findFirst({ where: { id, schoolId: me.schoolId } });
    if (!a) throw new NotFoundException('Admission not found');
    if (a.status === 'ADMITTED') throw new ConflictException('This child is already admitted');
    if (!a.dob) throw new BadRequestException('Add the date of birth before admitting');
    const cls = await tx.classSection.findFirst({ where: { id: d.classSectionId, schoolId: me.schoolId, sessionId: a.sessionId } });
    if (!cls) throw new BadRequestException('Pick a class from this session');
    if (cls.grade !== a.grade) throw new BadRequestException(`Pick a section of ${gradeLabel(a.grade)}, or change the class applied for`);
    // Same child admitted twice (same name, same parent phone)?
    const twin = await tx.student.findFirst({
      where: { schoolId: me.schoolId, status: 'ACTIVE', guardianPhone: a.phone, name: { equals: a.childName.trim(), mode: 'insensitive' } },
      select: { admissionNo: true },
    });
    if (twin) throw new ConflictException(`${a.childName} with this parent phone is already a student (adm. no. ${twin.admissionNo})`);

    const s = await this.students.createIn(tx, me, {
      name: a.childName, admissionNo: d.admissionNo, classSectionId: cls.id, dob: a.dob, gender: a.gender,
      guardianName: a.guardianName, guardianPhone: a.phone, address: a.address, rte: a.rte, transport: a.transport, admittedOn: indiaToday(),
    });
    await tx.admission.update({ where: { id }, data: { status: 'ADMITTED', studentId: s.id, closedReason: null, touchedAt: new Date() } });
    const bills = await this.fees.makeBills(tx, me.schoolId, monthKey(indiaToday()), [s.id]);
    const due = await tx.invoice.aggregate({ where: { studentId: s.id, status: { in: ['DUE', 'PARTLY_PAID'] } }, _sum: { totalPaise: true } });
    await this.audit.log(
      { schoolId: me.schoolId, actorId: me.id, action: 'admission.admit', entity: 'Admission', entityId: id, summary: `${me.name} admitted ${a.childName} to ${className(cls.grade, cls.section)} · adm. no. ${s.admissionNo}` },
      tx,
    );
    return { studentId: s.id, admissionNo: s.admissionNo, cls: className(cls.grade, cls.section), bills: bills.bills, firstPaymentPaise: due._sum.totalPaise ?? 0 };
  }
}
