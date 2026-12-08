import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { className, gradeLabel } from '@vidya/db';
import type { AuthUser } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';
import { currentSession } from '../common/session';
import { indiaDayRange, indiaToday } from '../fees/billing';
import { closedReason, dayKey, fromKey, pct } from '../attendance/rules';

const ist = (d: Date) => new Date(d.getTime() + 330 * 60000);

/**
 * Read-only reports. Each one returns plain rows that the web shows as a table
 * and downloads as a CSV for Excel. Nothing here writes to the database.
 */
@Injectable()
export class ReportsService {
  constructor(private prisma: PrismaService) {}

  /** Students per class: boys, girls, RTE, bus, new this session. */
  async strength(me: AuthUser) {
    const session = await currentSession(this.prisma, me.schoolId);
    const [sections, enr, left] = await Promise.all([
      this.prisma.classSection.findMany({ where: { schoolId: me.schoolId, sessionId: session.id }, orderBy: { sortOrder: 'asc' }, select: { id: true, grade: true, section: true, classTeacher: { select: { name: true } } } }),
      this.prisma.enrollment.findMany({
        where: { schoolId: me.schoolId, sessionId: session.id, student: { status: 'ACTIVE' } },
        select: { classSectionId: true, student: { select: { gender: true, rte: true, transport: true, admittedOn: true } } },
      }),
      this.prisma.student.count({ where: { schoolId: me.schoolId, status: 'LEFT', leftOn: { gte: session.startsOn } } }),
    ]);
    const rows = sections.map((c) => {
      const kids = enr.filter((e) => e.classSectionId === c.id).map((e) => e.student);
      return {
        cls: className(c.grade, c.section),
        teacher: c.classTeacher?.name ?? null,
        total: kids.length,
        boys: kids.filter((k) => k.gender === 'MALE').length,
        girls: kids.filter((k) => k.gender === 'FEMALE').length,
        notSaid: kids.filter((k) => k.gender !== 'MALE' && k.gender !== 'FEMALE').length,
        rte: kids.filter((k) => k.rte).length,
        bus: kids.filter((k) => k.transport).length,
        newThisSession: kids.filter((k) => k.admittedOn && k.admittedOn >= session.startsOn).length,
      };
    });
    const sum = (k: keyof (typeof rows)[number]) => rows.reduce((a, r) => a + (r[k] as number), 0);
    return {
      session: session.name,
      rows,
      total: { total: sum('total'), boys: sum('boys'), girls: sum('girls'), notSaid: sum('notSaid'), rte: sum('rte'), bus: sum('bus'), newThisSession: sum('newThisSession') },
      leftThisSession: left,
    };
  }

  /** The student register: one row per active student, with every field we hold. */
  async students(me: AuthUser, classId?: string) {
    const session = await currentSession(this.prisma, me.schoolId);
    const rows = await this.prisma.enrollment.findMany({
      where: { schoolId: me.schoolId, sessionId: session.id, student: { status: 'ACTIVE' }, ...(classId ? { classSectionId: classId } : {}) },
      select: {
        rollNo: true,
        classSection: { select: { grade: true, section: true, sortOrder: true } },
        student: { select: { id: true, admissionNo: true, name: true, dob: true, gender: true, guardianName: true, guardianPhone: true, address: true, rte: true, transport: true, admittedOn: true } },
      },
    });
    rows.sort((a, b) => a.classSection.sortOrder - b.classSection.sortOrder || (a.rollNo ?? 9999) - (b.rollNo ?? 9999) || a.student.name.localeCompare(b.student.name));
    return {
      session: session.name,
      rows: rows.map((r) => ({
        ...r.student,
        dob: r.student.dob ? dayKey(r.student.dob) : null,
        admittedOn: r.student.admittedOn ? dayKey(r.student.admittedOn) : null,
        cls: className(r.classSection.grade, r.classSection.section),
        rollNo: r.rollNo,
      })),
    };
  }

  /** Receipts between two India dates, with totals by mode and by day. Cancelled receipts are listed but not counted. */
  async collection(me: AuthUser, from: string, to: string) {
    if (to < from) throw new BadRequestException('The "to" date is before the "from" date.');
    if ((fromKey(to).getTime() - fromKey(from).getTime()) / 86400000 > 366) throw new BadRequestException('Pick at most one year at a time.');
    const [start] = indiaDayRange(from);
    const [, end] = indiaDayRange(to);
    const pays = await this.prisma.payment.findMany({
      where: { schoolId: me.schoolId, receivedAt: { gte: start, lt: end } },
      orderBy: { receivedAt: 'asc' },
      select: {
        id: true, receiptNo: true, amountPaise: true, mode: true, reference: true, receivedAt: true, voidedAt: true, voidReason: true,
        receivedBy: { select: { name: true } },
        student: { select: { id: true, name: true, admissionNo: true, enrollments: { where: { session: { isCurrent: true } }, select: { classSection: { select: { grade: true, section: true } } } } } },
      },
    });
    const live = pays.filter((p) => !p.voidedAt);
    const byMode: Record<string, { paise: number; receipts: number }> = {};
    const byDay: Record<string, { paise: number; receipts: number }> = {};
    for (const p of live) {
      const m = (byMode[p.mode] ??= { paise: 0, receipts: 0 });
      m.paise += p.amountPaise; m.receipts++;
      const d = (byDay[dayKey(ist(p.receivedAt))] ??= { paise: 0, receipts: 0 });
      d.paise += p.amountPaise; d.receipts++;
    }
    return {
      from, to,
      totalPaise: live.reduce((a, p) => a + p.amountPaise, 0),
      receipts: live.length,
      cancelled: pays.length - live.length,
      byMode: Object.entries(byMode).map(([mode, v]) => ({ mode, ...v })),
      byDay: Object.entries(byDay).sort().map(([day, v]) => ({ day, ...v })),
      rows: pays.map((p) => {
        const c = p.student.enrollments[0]?.classSection;
        return {
          id: p.id, receiptNo: p.receiptNo, at: p.receivedAt, studentId: p.student.id, student: p.student.name, admissionNo: p.student.admissionNo,
          cls: c ? className(c.grade, c.section) : null, mode: p.mode, reference: p.reference, amountPaise: p.amountPaise, by: p.receivedBy.name,
          cancelled: !!p.voidedAt, cancelReason: p.voidReason,
        };
      }),
    };
  }

  /** The attendance register: students down, days across, like the paper register. */
  async register(me: AuthUser, classId: string, month: string) {
    const session = await currentSession(this.prisma, me.schoolId);
    const sec = await this.prisma.classSection.findFirst({ where: { id: classId, schoolId: me.schoolId, sessionId: session.id }, include: { classTeacher: { select: { name: true } } } });
    if (!sec) throw new NotFoundException('Class not found');
    const first = fromKey(month + '-01');
    const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
    const today = indiaToday();
    const [days, holidays, enr] = await Promise.all([
      this.prisma.attendanceDay.findMany({ where: { classSectionId: sec.id, date: { gte: first, lte: last } }, select: { date: true, marks: { select: { enrollmentId: true, status: true } } } }),
      this.prisma.holiday.findMany({ where: { schoolId: me.schoolId, date: { gte: first, lte: last } }, select: { date: true, name: true } }),
      this.prisma.enrollment.findMany({
        where: { classSectionId: sec.id, OR: [{ student: { status: 'ACTIVE' } }, { student: { leftOn: { gte: first } } }] },
        select: { id: true, rollNo: true, student: { select: { id: true, name: true, admissionNo: true, status: true, leftOn: true } } },
      }),
    ]);
    const hol = new Map(holidays.map((h) => [dayKey(h.date), h.name]));
    const taken = new Map(days.map((d) => [dayKey(d.date), new Map(d.marks.map((m) => [m.enrollmentId, m.status]))]));
    const dates: { date: string; closed: string | null; taken: boolean; future: boolean }[] = [];
    for (let d = first; d <= last; d = new Date(d.getTime() + 86400000)) {
      const k = dayKey(d);
      dates.push({ date: k, closed: closedReason(d, hol), taken: taken.has(k), future: d > today });
    }
    enr.sort((a, b) => (a.rollNo ?? 9999) - (b.rollNo ?? 9999) || a.student.name.localeCompare(b.student.name));
    const rows = enr.map((e) => {
      const marks = dates.map((d) => (taken.get(d.date)?.get(e.id) ?? null) as 'PRESENT' | 'ABSENT' | 'LATE' | 'LEAVE' | null);
      const present = marks.filter((m) => m === 'PRESENT' || m === 'LATE').length;
      const total = marks.filter((m) => m).length;
      return { studentId: e.student.id, name: e.student.name, admissionNo: e.student.admissionNo, rollNo: e.rollNo, left: e.student.status === 'LEFT' ? (e.student.leftOn ? dayKey(e.student.leftOn) : '') : null, marks, present, absent: total - present, pct: pct(present, total) };
    });
    return {
      cls: className(sec.grade, sec.section), teacher: sec.classTeacher?.name ?? null, month,
      dates, rows,
      daysTaken: dates.filter((d) => d.taken).length,
      daysMissed: dates.filter((d) => !d.taken && !d.closed && !d.future && d.date >= dayKey(session.startsOn)).length,
    };
  }

  /** Records missing what UDISE+ and the TC need. */
  async dataCheck(me: AuthUser) {
    const session = await currentSession(this.prisma, me.schoolId);
    const rows = await this.prisma.enrollment.findMany({
      where: { schoolId: me.schoolId, sessionId: session.id, student: { status: 'ACTIVE' } },
      select: { classSection: { select: { grade: true, section: true, sortOrder: true } }, student: { select: { id: true, name: true, admissionNo: true, dob: true, gender: true, guardianName: true, guardianPhone: true, address: true } } },
    });
    const total = rows.length;
    const items = rows
      .map((r) => {
        const s = r.student;
        const missing = [!s.dob && 'Date of birth', !s.gender && 'Gender', !s.guardianName && 'Parent name', !s.guardianPhone && 'Parent phone', !s.address && 'Address'].filter(Boolean) as string[];
        return { studentId: s.id, name: s.name, admissionNo: s.admissionNo, cls: className(r.classSection.grade, r.classSection.section), sort: r.classSection.sortOrder, missing };
      })
      .filter((r) => r.missing.length)
      .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name))
      .map(({ sort: _sort, ...r }) => r);
    const count = (f: string) => items.filter((i) => i.missing.includes(f)).length;
    return {
      total,
      complete: total - items.length,
      byField: ['Date of birth', 'Gender', 'Parent name', 'Parent phone', 'Address'].map((f) => ({ field: f, missing: count(f) })),
      rows: items,
    };
  }

  /** Students who left this session, with TC numbers. */
  async left(me: AuthUser) {
    const session = await currentSession(this.prisma, me.schoolId);
    const rows = await this.prisma.student.findMany({
      where: { schoolId: me.schoolId, status: 'LEFT', leftOn: { gte: session.startsOn } },
      orderBy: { leftOn: 'desc' },
      select: { id: true, name: true, admissionNo: true, leftOn: true, leftReason: true, tcNo: true, tcIssuedOn: true, tcDuesPaise: true, enrollments: { orderBy: { session: { startsOn: 'desc' } }, take: 1, select: { classSection: { select: { grade: true, section: true } } } } },
    });
    return {
      session: session.name,
      rows: rows.map((r) => ({
        studentId: r.id, name: r.name, admissionNo: r.admissionNo, cls: r.enrollments[0] ? className(r.enrollments[0].classSection.grade, r.enrollments[0].classSection.section) : null,
        leftOn: r.leftOn ? dayKey(r.leftOn) : null, reason: r.leftReason, tcNo: r.tcNo, tcIssuedOn: r.tcIssuedOn ? dayKey(r.tcIssuedOn) : null, tcDuesPaise: r.tcDuesPaise ?? 0,
      })),
    };
  }

  /** Admissions this session: how families heard of us, and how far each got. */
  async admissions(me: AuthUser) {
    const session = await currentSession(this.prisma, me.schoolId);
    const [bySource, byGrade] = await Promise.all([
      this.prisma.admission.groupBy({ by: ['source', 'status'], where: { schoolId: me.schoolId, sessionId: session.id }, _count: true }),
      this.prisma.admission.groupBy({ by: ['grade', 'status'], where: { schoolId: me.schoolId, sessionId: session.id }, _count: true }),
    ]);
    const shape = <K extends string>(rows: ({ status: string; _count: number } & Record<K, string | null>)[], key: K) => {
      const m = new Map<string, Record<string, number>>();
      for (const r of rows) {
        const k = r[key] ?? 'Not said';
        const o = m.get(k) ?? { ENQUIRY: 0, VISIT: 0, FORM: 0, ADMITTED: 0, NOT_JOINING: 0 };
        o[r.status] += r._count;
        m.set(k, o);
      }
      return [...m].map(([name, c]) => ({ name, ...c, total: Object.values(c).reduce((a, b) => a + b, 0), joinedPct: pct(c.ADMITTED, Object.values(c).reduce((a, b) => a + b, 0)) }));
    };
    const GR = ['Nursery', 'LKG', 'UKG', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
    return {
      session: session.name,
      bySource: shape(bySource as never, 'source').sort((a, b) => b.total - a.total),
      byClass: shape(byGrade as never, 'grade').sort((a, b) => GR.indexOf(a.name) - GR.indexOf(b.name)).map((r) => ({ ...r, name: gradeLabel(r.name) })),
    };
  }
}
