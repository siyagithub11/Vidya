import { Injectable } from '@nestjs/common';
import { monthKey } from '@vidya/db';
import type { AuthUser } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';
import { indiaDayRange, indiaToday } from '../fees/billing';
import { PaymentsService } from '../fees/payments.service';
import { AttendanceService } from '../attendance/attendance.service';

// `text` is a template with {n}/{amount}; the web fills it (and shows it in Hindi when asked). Same for `action`.
export interface Attention { tone: 'danger' | 'warning' | 'info'; text: string; vars?: Record<string, string | number>; href: string; action: string }
const pl = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** "Your whole school in five seconds": one call for the home page, shaped by role. */
@Injectable()
export class DashboardService {
  constructor(private prisma: PrismaService, private payments: PaymentsService, private attendance: AttendanceService) {}

  async get(me: AuthUser) {
    const schoolId = me.schoolId;
    const [school, session] = await Promise.all([
      this.prisma.school.findUniqueOrThrow({ where: { id: schoolId }, select: { setupDone: true } }),
      this.prisma.academicSession.findFirst({ where: { schoolId, isCurrent: true } }),
    ]);
    const today = indiaToday();
    const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
    const [students, joinedThisMonth, classes, staff, dobMissing] = await Promise.all([
      this.prisma.student.count({ where: { schoolId, status: 'ACTIVE' } }),
      this.prisma.student.count({ where: { schoolId, status: 'ACTIVE', admittedOn: { gte: monthStart }, importBatchId: null } }),
      session ? this.prisma.classSection.count({ where: { sessionId: session.id } }) : 0,
      this.prisma.user.count({ where: { schoolId, active: true } }),
      this.prisma.student.count({ where: { schoolId, status: 'ACTIVE', dob: null } }),
    ]);
    const base = { setupDone: school.setupDone, session: session ? { name: session.name, status: session.status } : null, students: { active: students, joinedThisMonth, dobMissing }, classes, staff };
    const office = me.role === 'OWNER' || me.role === 'ADMIN';
    // Attendance today: the office sees the whole school, a teacher sees their own classes.
    const att = session && (office || me.role === 'TEACHER') && today >= session.startsOn && today <= session.endsOn ? await this.attendance.overview(me) : null;
    const attendance = att
      ? {
          closed: att.closed,
          canTake: att.canTake,
          ...att.totals,
          // Before 10 AM classes are still marking, so "not marked" is not a problem yet.
          inProgress: indiaHour() < 10 && att.totals.toMark > 0,
          mine: me.role === 'TEACHER' ? att.sections.map((c) => ({ id: c.id, name: c.name, students: c.students, day: c.day ? { present: c.day.present, absent: c.day.absent } : null })) : undefined,
        }
      : null;
    if (me.role === 'TEACHER' || !session) return { ...base, attendance, fees: null, admissions: null, attention: [] as Attention[], activity: [] };

    const stale = new Date(Date.now() - 2 * 86400000);
    const [fees, last7, adm, staleEnquiries, visitsToday] = await Promise.all([
      this.payments.summary(schoolId),
      this.collectionByDay(schoolId, today, 7),
      this.prisma.admission.groupBy({ by: ['status'], where: { schoolId, sessionId: session.id }, _count: true }),
      this.prisma.admission.count({ where: { schoolId, sessionId: session.id, status: 'ENQUIRY', touchedAt: { lt: stale } } }),
      this.prisma.admission.count({ where: { schoolId, sessionId: session.id, status: 'VISIT', visitOn: today } }),
    ]);
    const n = (s: string) => adm.find((a) => a.status === s)?._count ?? 0;
    const admissions = { enquiry: n('ENQUIRY'), visit: n('VISIT'), form: n('FORM'), admitted: n('ADMITTED'), open: n('ENQUIRY') + n('VISIT') + n('FORM'), stale: staleEnquiries, visitsToday };

    const attention: Attention[] = [];
    const rs = (p: number) => '₹' + (p / 100).toLocaleString('en-IN');
    if (!school.setupDone && (me.role === 'OWNER' || me.role === 'ADMIN')) attention.push({ tone: 'warning', text: 'School setup is not finished', href: '/setup', action: 'Open setup' });
    // Last 45 days of the school year (and after it ends): get next year ready.
    const left = Math.round((session.endsOn.getTime() - today.getTime()) / 86_400_000);
    if ((me.role === 'OWNER' || me.role === 'ADMIN') && left <= 45) {
      attention.push(left >= 0
        ? { tone: 'info', text: pl(left, 'This school year ends in {n} day. Get next year ready.', 'This school year ends in {n} days. Get next year ready.'), vars: { n: left }, href: '/new-year', action: 'Get ready' }
        : { tone: 'warning', text: 'This school year has ended. Start the next one.', href: '/new-year', action: 'Start next year' });
    }
    if (session.status === 'OPEN' && (!fees.billedThrough || fees.billedThrough < monthKey(today))) {
      attention.push({ tone: 'warning', text: 'Bills for this month are not made yet', href: '/fees', action: 'Make bills' });
    }
    if (fees.overdueStudents) attention.push({ tone: 'danger', text: pl(fees.overdueStudents, '{n} student has overdue fees ({amount})', '{n} students have overdue fees ({amount})'), vars: { n: fees.overdueStudents, amount: rs(fees.overduePaise) }, href: '/fees?overdue=1', action: 'See list' });
    if (staleEnquiries) attention.push({ tone: 'warning', text: pl(staleEnquiries, '{n} enquiry not called in 2 days', '{n} enquiries not called in 2 days'), vars: { n: staleEnquiries }, href: '/admissions', action: 'Call now' });
    if (visitsToday) attention.push({ tone: 'info', text: pl(visitsToday, '{n} school visit booked for today', '{n} school visits booked for today'), vars: { n: visitsToday }, href: '/admissions', action: 'See visits' });
    if (att && !att.closed && att.totals.toMark && indiaHour() >= 10 && office) {
      attention.push({ tone: 'warning', text: pl(att.totals.toMark, '{n} class has not taken attendance today', '{n} classes have not taken attendance today'), vars: { n: att.totals.toMark }, href: '/attendance', action: 'See classes' });
    }
    const uninformed = att?.streaks.filter((s) => !s.informed).length ?? 0;
    if (uninformed) attention.push({ tone: 'danger', text: pl(uninformed, '{n} student absent 3 days or more with no leave note', '{n} students absent 3 days or more with no leave note'), vars: { n: uninformed }, href: '/attendance#absent', action: 'Call parents' });
    if (dobMissing) attention.push({ tone: 'info', text: pl(dobMissing, '{n} student without a date of birth (needed for UDISE+)', '{n} students without a date of birth (needed for UDISE+)'), vars: { n: dobMissing }, href: '/students', action: 'Fix' });

    const activity =
      me.role === 'OWNER' || me.role === 'ADMIN'
        ? await this.prisma.auditLog.findMany({
            where: { schoolId, action: { notIn: ['student.view', 'auth.login', 'auth.logout'] } },
            orderBy: { at: 'desc' },
            take: 8,
            select: { id: true, summary: true, at: true },
          })
        : [];

    return { ...base, attendance: office ? attendance : null, fees: { ...fees, last7 }, admissions, attention, activity };
  }

  /** Money collected per India day for the last `days` days, oldest first, zero-filled. */
  private async collectionByDay(schoolId: string, today: Date, days: number) {
    const keys = Array.from({ length: days }, (_, i) => new Date(today.getTime() - (days - 1 - i) * 86400000).toISOString().slice(0, 10));
    const [from] = indiaDayRange(keys[0]);
    const [, to] = indiaDayRange(keys[keys.length - 1]);
    const rows = await this.prisma.$queryRaw<{ day: string; paise: bigint; n: bigint }[]>`
      SELECT to_char(received_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day, SUM(amount_paise) AS paise, COUNT(*) AS n
      FROM payments WHERE school_id = ${schoolId} AND voided_at IS NULL AND received_at >= ${from} AND received_at < ${to}
      GROUP BY 1`;
    return keys.map((day) => {
      const r = rows.find((x) => x.day === day);
      return { day, paise: Number(r?.paise ?? 0), receipts: Number(r?.n ?? 0) };
    });
  }
}

/** Hour of the day in India, 0–23. */
function indiaHour(now = new Date()) {
  return new Date(now.getTime() + 330 * 60000).getUTCHours();
}
