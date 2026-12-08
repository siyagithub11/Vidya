import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { className, monthKey, paiseInWords, paiseInWordsHi } from '@vidya/db';
import type { AuthUser } from '../common/decorators';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { assertOpen, currentSession } from '../common/session';
import { indiaToday } from '../fees/billing';

const rs = (p: number) => '₹' + (p / 100).toLocaleString('en-IN');
const day = (d: Date) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** Leaving school, transfer certificates (TC) and roll numbers. */
@Injectable()
export class RecordsService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  /** Fees still unpaid on all bills (late fine not included; it is worked out at the counter). */
  private async dues(studentId: string) {
    // Same rule as the counter: bills up to this month, plus late-fine bills.
    const r = await this.prisma.invoice.aggregate({
      where: { studentId, status: { in: ['DUE', 'PARTLY_PAID'] }, OR: [{ period: { lte: monthKey(indiaToday()) } }, { period: { startsWith: 'fine-' } }] },
      _sum: { totalPaise: true, paidPaise: true },
    });
    return (r._sum.totalPaise ?? 0) - (r._sum.paidPaise ?? 0);
  }

  private async student(schoolId: string, id: string) {
    const s = await this.prisma.student.findFirst({
      where: { id, schoolId },
      include: { enrollments: { include: { session: true, classSection: true }, orderBy: { session: { startsOn: 'asc' } } } },
    });
    if (!s) throw new NotFoundException('Student not found');
    return s;
  }

  /** What the "Leaves school / Issue TC" screen needs. */
  async leaving(me: AuthUser, id: string) {
    const s = await this.student(me.schoolId, id);
    const dues = await this.dues(s.id);
    const last = s.enrollments.at(-1);
    return {
      student: { id: s.id, name: s.name, admissionNo: s.admissionNo, status: s.status, admittedOn: s.admittedOn, leftOn: s.leftOn, leftReason: s.leftReason, conduct: s.conduct, tcNo: s.tcNo, tcIssuedOn: s.tcIssuedOn },
      cls: last ? className(last.classSection.grade, last.classSection.section) : null,
      duesPaise: dues,
      // Design: the TC is locked while fees are pending; only the owner may issue it anyway, with a reason.
      tcLocked: dues > 0 ? `TC locked — ${rs(dues)} fees pending.` : null,
      canOverride: me.role === 'OWNER',
    };
  }

  async leave(me: AuthUser, id: string, b: { leftOn: string; reason: string; conduct: string; issueTc: boolean; override?: string }) {
    const s = await this.student(me.schoolId, id);
    if (s.status !== 'ACTIVE') throw new ConflictException(`${s.name} has already left the school.`);
    const leftOn = new Date(b.leftOn + 'T00:00:00Z');
    if (leftOn > indiaToday()) throw new BadRequestException('The leaving date cannot be in the future.');
    if (s.admittedOn && leftOn < s.admittedOn) throw new BadRequestException(`${s.name} joined on ${day(s.admittedOn)}. The leaving date must be after that.`);

    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'student:' + s.id}))`;
      const tc = b.issueTc ? await this.tcFields(tx, me, s.id, s.name, b.override) : null;
      await tx.student.update({
        where: { id: s.id },
        data: { status: 'LEFT', leftOn, leftReason: b.reason, conduct: b.conduct, ...(tc ?? {}) },
      });
      await this.audit.log(
        {
          schoolId: me.schoolId, actorId: me.id, action: 'student.leave', entity: 'Student', entityId: s.id,
          summary: `${me.name} marked ${s.name} as left on ${day(leftOn)} (${b.reason})` + (tc ? `, TC ${tc.tcNo}` + (tc.tcDuesPaise ? ` with ${rs(tc.tcDuesPaise)} pending: ${b.override}` : '') : ''),
          after: { leftOn: b.leftOn, reason: b.reason, conduct: b.conduct, tcNo: tc?.tcNo ?? null },
        },
        tx,
      );
      return { ok: true, tcNo: tc?.tcNo ?? null };
    });
  }

  /** TC for a student who left earlier without one. */
  async issueTc(me: AuthUser, id: string, b: { override?: string }) {
    const s = await this.student(me.schoolId, id);
    if (s.status !== 'LEFT') throw new ConflictException(`Mark ${s.name} as left first.`);
    if (s.tcNo) throw new ConflictException(`TC ${s.tcNo} was already issued.`);
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'student:' + s.id}))`;
      const tc = await this.tcFields(tx, me, s.id, s.name, b.override);
      await tx.student.update({ where: { id: s.id }, data: tc });
      await this.audit.log(
        { schoolId: me.schoolId, actorId: me.id, action: 'student.tc', entity: 'Student', entityId: s.id, summary: `${me.name} issued TC ${tc.tcNo} to ${s.name}` + (tc.tcDuesPaise ? ` with ${rs(tc.tcDuesPaise)} pending: ${b.override}` : '') },
        tx,
      );
      return { ok: true, tcNo: tc.tcNo };
    });
  }

  private async tcFields(tx: Parameters<Parameters<PrismaService['$transaction']>[0]>[0], me: AuthUser, studentId: string, name: string, override?: string) {
    const due = await this.dues(studentId);
    if (due > 0) {
      if (me.role !== 'OWNER') throw new ForbiddenException(`TC locked — ${rs(due)} fees pending. Collect the fees, or ask the owner to issue it with a reason.`);
      if (!override || override.trim().length < 10) throw new BadRequestException(`${rs(due)} is pending for ${name}. Write why the TC is issued anyway (at least 10 letters).`);
    }
    const session = await currentSession(tx, me.schoolId);
    const [{ tc_seq }] = await tx.$queryRaw<{ tc_seq: number }[]>`UPDATE schools SET tc_seq = tc_seq + 1 WHERE id = ${me.schoolId} RETURNING tc_seq`;
    return {
      tcNo: `TC/${session.name}/${String(tc_seq).padStart(4, '0')}`,
      tcIssuedOn: indiaToday(),
      tcIssuedById: me.id,
      tcDuesPaise: due > 0 ? due : null,
      tcOverride: due > 0 ? override!.trim() : null,
    };
  }

  /** Undo "left" when it was a mistake. Not possible once a TC is issued. */
  async rejoin(me: AuthUser, id: string) {
    const s = await this.student(me.schoolId, id);
    if (s.status !== 'LEFT') throw new ConflictException(`${s.name} is already active.`);
    if (s.tcNo) throw new ForbiddenException(`TC ${s.tcNo} was issued, so ${s.name} cannot simply rejoin. Add a new admission instead.`);
    await this.prisma.$transaction(async (tx) => {
      await tx.student.update({ where: { id: s.id }, data: { status: 'ACTIVE', leftOn: null, leftReason: null, conduct: null } });
      await this.audit.log({ schoolId: me.schoolId, actorId: me.id, action: 'student.rejoin', entity: 'Student', entityId: s.id, summary: `${me.name} marked ${s.name} as studying here again (was left on ${s.leftOn ? day(s.leftOn) : '—'})` }, tx);
    });
    return { ok: true };
  }

  /** Everything printed on the TC. */
  async tc(me: AuthUser, id: string) {
    const s = await this.student(me.schoolId, id);
    if (!s.tcNo) throw new NotFoundException('No TC has been issued for this student.');
    const [school, issuer, admission] = await Promise.all([
      this.prisma.school.findUniqueOrThrow({ where: { id: me.schoolId } }),
      s.tcIssuedById ? this.prisma.user.findUnique({ where: { id: s.tcIssuedById }, select: { name: true } }) : null,
      this.prisma.admission.findUnique({ where: { studentId: s.id }, select: { motherName: true } }),
    ]);
    const first = s.enrollments[0];
    const last = s.enrollments.at(-1);
    // Attendance in the last year studied (school days the class took attendance).
    const att = last
      ? await this.prisma.attendanceMark.groupBy({ by: ['status'], where: { studentId: s.id, enrollmentId: last.id }, _count: true })
      : [];
    const total = att.reduce((a, r) => a + r._count, 0);
    const present = att.filter((r) => r.status === 'PRESENT' || r.status === 'LATE').reduce((a, r) => a + r._count, 0);
    return {
      school: { name: school.name, board: school.board, udise: school.udise, address: [school.address, school.city, school.state, school.pincode].filter(Boolean).join(', '), phone: school.phone, email: school.email },
      tcNo: s.tcNo,
      issuedOn: s.tcIssuedOn,
      issuedBy: issuer?.name ?? null,
      student: {
        name: s.name, admissionNo: s.admissionNo, dob: s.dob, gender: s.gender, guardianName: s.guardianName, motherName: admission?.motherName ?? null, rte: s.rte,
        admittedOn: s.admittedOn, firstClass: first ? className(first.classSection.grade, first.classSection.section) : null,
        lastClass: last ? className(last.classSection.grade, last.classSection.section) : null, lastSession: last?.session.name ?? null,
        leftOn: s.leftOn, reason: s.leftReason, conduct: s.conduct,
      },
      attendance: total ? { present, total } : null,
      duesPaise: s.tcDuesPaise ?? 0,
      duesInWords: s.tcDuesPaise ? paiseInWords(s.tcDuesPaise) : null,
      duesInWordsHi: s.tcDuesPaise ? paiseInWordsHi(s.tcDuesPaise) : null,
    };
  }

  // ───────────── roll numbers ─────────────

  async rolls(me: AuthUser, sectionId: string) {
    const session = await currentSession(this.prisma, me.schoolId);
    const sec = await this.prisma.classSection.findFirst({ where: { id: sectionId, schoolId: me.schoolId, sessionId: session.id } });
    if (!sec) throw new NotFoundException('Class not found');
    if (me.role === 'TEACHER' && sec.classTeacherId !== me.id) throw new ForbiddenException('Only the class teacher or the office can see this class.');
    const rows = await this.prisma.enrollment.findMany({
      where: { classSectionId: sec.id, student: { status: 'ACTIVE' } },
      select: { id: true, rollNo: true, student: { select: { id: true, name: true, admissionNo: true, gender: true } } },
    });
    rows.sort((a, b) => (a.rollNo ?? 9999) - (b.rollNo ?? 9999) || a.student.name.localeCompare(b.student.name));
    return {
      section: { id: sec.id, name: className(sec.grade, sec.section) },
      closed: session.status === 'CLOSED',
      rows: rows.map((r) => ({ enrollmentId: r.id, rollNo: r.rollNo, studentId: r.student.id, name: r.student.name, admissionNo: r.student.admissionNo })),
    };
  }

  async saveRolls(me: AuthUser, sectionId: string, rolls: { enrollmentId: string; rollNo: number | null }[]) {
    const session = await currentSession(this.prisma, me.schoolId);
    assertOpen(session);
    const sec = await this.prisma.classSection.findFirst({ where: { id: sectionId, schoolId: me.schoolId, sessionId: session.id } });
    if (!sec) throw new NotFoundException('Class not found');
    const taken = new Map<number, number>();
    for (const r of rolls) if (r.rollNo != null) taken.set(r.rollNo, (taken.get(r.rollNo) ?? 0) + 1);
    const dup = [...taken].filter(([, n]) => n > 1).map(([k]) => k);
    if (dup.length) throw new BadRequestException(`Roll number${dup.length > 1 ? 's' : ''} ${dup.join(', ')} ${dup.length > 1 ? 'are' : 'is'} given twice.`);

    const name = className(sec.grade, sec.section);
    return this.prisma.$transaction(async (tx) => {
      const ours = await tx.enrollment.findMany({ where: { classSectionId: sec.id, id: { in: rolls.map((r) => r.enrollmentId) } }, select: { id: true, rollNo: true } });
      if (ours.length !== rolls.length) throw new ConflictException('The class list changed. Reload the page.');
      // Students who left keep their old number; it must not clash with a new one.
      const others = await tx.enrollment.findMany({ where: { classSectionId: sec.id, id: { notIn: ours.map((o) => o.id) }, rollNo: { not: null } }, select: { rollNo: true } });
      const clash = others.filter((o) => taken.has(o.rollNo!)).map((o) => o.rollNo);
      if (clash.length) throw new BadRequestException(`Roll number ${clash.join(', ')} belongs to a student who left. Use another number.`);
      let changed = 0;
      for (const r of rolls) {
        if (ours.find((o) => o.id === r.enrollmentId)!.rollNo === r.rollNo) continue;
        await tx.enrollment.update({ where: { id: r.enrollmentId }, data: { rollNo: r.rollNo } });
        changed++;
      }
      if (changed) {
        await this.audit.log({ schoolId: me.schoolId, actorId: me.id, action: 'class.rolls', entity: 'ClassSection', entityId: sec.id, summary: `${me.name} set roll numbers for ${name} (${changed} changed)` }, tx);
      }
      return { ok: true, changed };
    });
  }
}
