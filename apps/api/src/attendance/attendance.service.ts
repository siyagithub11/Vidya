import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { className, type Prisma } from '@vidya/db';
import type { AuthUser } from '../common/decorators';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { currentSession } from '../common/session';
import { indiaToday } from '../fees/billing';
import { absentStreaks, closedReason, classGroup, countMarks, dayKey, fromKey, GROUP_ORDER, pct, type Mark } from './rules';

type Tx = Prisma.TransactionClient;
const OFFICE = (me: AuthUser) => me.role === 'OWNER' || me.role === 'ADMIN';
const LABEL: Record<Mark, string> = { PRESENT: 'Present', ABSENT: 'Absent', LATE: 'Late', LEAVE: 'Absent – informed' };
const short = (d: Date) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

@Injectable()
export class AttendanceService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  // ───────────── helpers ─────────────

  private async holidays(schoolId: string, from: Date, to: Date) {
    const rows = await this.prisma.holiday.findMany({ where: { schoolId, date: { gte: from, lte: to } }, select: { date: true, name: true } });
    return new Map(rows.map((h) => [dayKey(h.date), h.name]));
  }

  /** Parse ?date=, default today (India). Must be inside the session and not in the future. */
  private pickDate(raw: string | undefined, session: { startsOn: Date; endsOn: Date }) {
    const today = indiaToday();
    const date = raw ? fromKey(raw) : today;
    if (Number.isNaN(date.getTime())) throw new BadRequestException('Pick a date');
    if (date > today) throw new BadRequestException('Attendance cannot be taken for a future day.');
    if (date < session.startsOn || date > session.endsOn) throw new BadRequestException('This date is outside the current session.');
    return { date, isToday: date.getTime() === today.getTime() };
  }

  /** Students who were in the class on that day: joined on or before it, not left before it. */
  private async roster(db: Tx | PrismaService, sectionId: string, date: Date) {
    const rows = await db.enrollment.findMany({
      where: {
        classSectionId: sectionId,
        student: {
          OR: [{ admittedOn: null }, { admittedOn: { lte: date } }],
          AND: [{ OR: [{ status: 'ACTIVE' }, { leftOn: { gt: date } }] }],
        },
      },
      select: { id: true, rollNo: true, student: { select: { id: true, name: true, admissionNo: true } } },
    });
    return rows.sort((a, b) => (a.rollNo ?? 9999) - (b.rollNo ?? 9999) || a.student.name.localeCompare(b.student.name));
  }

  /** May this user change attendance for this class on this day? Returns the reason if not. */
  private lockReason(me: AuthUser, s: { status: string }, isToday: boolean, closed: string | null, isMine: boolean): string | null {
    if (s.status === 'CLOSED') return 'This session is closed. Attendance can only be seen.';
    if (closed) return `School closed: ${closed}.`;
    if (OFFICE(me)) return null;
    if (!isMine) return 'Only the class teacher or the office can take attendance for this class.';
    if (!isToday) return 'Only today can be changed by the teacher. Ask the office to change an earlier day.';
    return null;
  }

  // ───────────── the day, for all classes (or a teacher's own) ─────────────

  async overview(me: AuthUser, rawDate?: string) {
    const session = await currentSession(this.prisma, me.schoolId);
    const { date, isToday } = this.pickDate(rawDate, session);
    const hol = await this.holidays(me.schoolId, date, date);
    const closed = closedReason(date, hol);

    const sections = await this.prisma.classSection.findMany({
      where: { schoolId: me.schoolId, sessionId: session.id, ...(OFFICE(me) ? {} : { classTeacherId: me.id }) },
      orderBy: { sortOrder: 'asc' },
      select: {
        id: true, grade: true, section: true,
        classTeacher: { select: { id: true, name: true } },
        attendanceDays: {
          where: { date },
          select: { presentCount: true, absentCount: true, lateCount: true, leaveCount: true, markedAt: true, updatedAt: true, markedBy: { select: { name: true } }, updatedBy: { select: { name: true } } },
        },
      },
    });
    const sizes = await this.rosterSizes(me.schoolId, session.id, date);

    const rows = sections.map((c) => {
      const d = c.attendanceDays[0];
      return {
        id: c.id,
        name: className(c.grade, c.section),
        grade: c.grade,
        teacher: c.classTeacher,
        students: sizes.get(c.id) ?? 0,
        day: d
          ? { present: d.presentCount, absent: d.absentCount, late: d.lateCount, leave: d.leaveCount, markedBy: d.markedBy.name, markedAt: d.markedAt, updatedBy: d.updatedBy?.name ?? null, updatedAt: d.updatedAt }
          : null,
      };
    });
    const withKids = rows.filter((r) => r.students > 0);
    const marked = withKids.filter((r) => r.day);
    const present = marked.reduce((s, r) => s + r.day!.present, 0);
    const total = marked.reduce((s, r) => s + r.day!.present + r.day!.absent, 0);

    return {
      date: dayKey(date),
      isToday,
      closed,
      session: { name: session.name, status: session.status },
      canTake: session.status === 'OPEN' && !closed && (OFFICE(me) || isToday),
      totals: {
        classes: withKids.length,
        marked: marked.length,
        toMark: closed ? 0 : withKids.length - marked.length,
        present,
        total,
        pct: pct(present, total),
        absent: marked.reduce((s, r) => s + r.day!.absent, 0),
        late: marked.reduce((s, r) => s + r.day!.late, 0),
      },
      sections: rows,
      streaks: OFFICE(me) ? await this.streaks(me.schoolId, session.id, date) : [],
    };
  }

  /** Students per class on a day, in one query. */
  private async rosterSizes(schoolId: string, sessionId: string, date: Date) {
    const rows = await this.prisma.enrollment.groupBy({
      by: ['classSectionId'],
      where: {
        schoolId, sessionId,
        student: { OR: [{ admittedOn: null }, { admittedOn: { lte: date } }], AND: [{ OR: [{ status: 'ACTIVE' }, { leftOn: { gt: date } }] }] },
      },
      _count: true,
    });
    return new Map(rows.map((r) => [r.classSectionId, r._count]));
  }

  /** Absent 3 school days or more in a row, up to `upTo`. Looks back 30 days. */
  async streaks(schoolId: string, sessionId: string, upTo: Date) {
    const from = new Date(upTo.getTime() - 30 * 86400000);
    const [days, marks] = await Promise.all([
      this.prisma.attendanceDay.findMany({ where: { schoolId, sessionId, date: { gte: from, lte: upTo } }, select: { classSectionId: true, date: true } }),
      this.prisma.attendanceMark.findMany({
        where: { schoolId, date: { gte: from, lte: upTo }, status: { in: ['ABSENT', 'LEAVE'] }, day: { sessionId }, student: { status: 'ACTIVE' } },
        select: { studentId: true, date: true, status: true, day: { select: { classSectionId: true } } },
      }),
    ]);
    const found = absentStreaks(
      days.map((d) => ({ sectionId: d.classSectionId, date: dayKey(d.date) })),
      marks.map((m) => ({ studentId: m.studentId, sectionId: m.day.classSectionId, date: dayKey(m.date), status: m.status as 'ABSENT' | 'LEAVE' })),
    );
    if (!found.length) return [];
    const [students, sections] = await Promise.all([
      this.prisma.student.findMany({ where: { id: { in: found.map((f) => f.studentId) } }, select: { id: true, name: true, guardianPhone: true } }),
      this.prisma.classSection.findMany({ where: { id: { in: found.map((f) => f.sectionId) } }, select: { id: true, grade: true, section: true } }),
    ]);
    return found.map((f) => {
      const st = students.find((s) => s.id === f.studentId)!;
      const c = sections.find((s) => s.id === f.sectionId)!;
      return { studentId: f.studentId, name: st.name, phone: st.guardianPhone, cls: className(c.grade, c.section), days: f.days, since: f.since, informed: f.informed };
    });
  }

  // ───────────── one class on one day ─────────────

  async section(me: AuthUser, sectionId: string, rawDate?: string) {
    const session = await currentSession(this.prisma, me.schoolId);
    const sec = await this.prisma.classSection.findFirst({
      where: { id: sectionId, schoolId: me.schoolId, sessionId: session.id },
      select: { id: true, grade: true, section: true, classTeacherId: true, classTeacher: { select: { name: true } } },
    });
    if (!sec) throw new NotFoundException('Class not found');
    const isMine = sec.classTeacherId === me.id;
    if (!OFFICE(me) && !isMine) throw new ForbiddenException('Only the class teacher or the office can open this class.');

    const { date, isToday } = this.pickDate(rawDate, session);
    const closed = closedReason(date, await this.holidays(me.schoolId, date, date));
    const [roster, day] = await Promise.all([
      this.roster(this.prisma, sec.id, date),
      this.prisma.attendanceDay.findUnique({
        where: { classSectionId_date: { classSectionId: sec.id, date } },
        select: { updatedAt: true, markedAt: true, markedBy: { select: { name: true } }, updatedBy: { select: { name: true } }, marks: { select: { enrollmentId: true, status: true } } },
      }),
    ]);
    const marks = new Map(day?.marks.map((m) => [m.enrollmentId, m.status]) ?? []);

    // Who was absent on the class's previous school day (a hint for the teacher).
    const prev = await this.prisma.attendanceDay.findFirst({
      where: { classSectionId: sec.id, date: { lt: date } },
      orderBy: { date: 'desc' },
      select: { date: true, marks: { where: { status: { in: ['ABSENT', 'LEAVE'] } }, select: { enrollmentId: true } } },
    });
    const absentBefore = new Set(prev?.marks.map((m) => m.enrollmentId) ?? []);

    return {
      date: dayKey(date),
      isToday,
      closed,
      section: { id: sec.id, name: className(sec.grade, sec.section), teacher: sec.classTeacher?.name ?? null },
      lock: this.lockReason(me, session, isToday, closed, isMine),
      day: day ? { version: day.updatedAt.toISOString(), markedBy: day.markedBy.name, markedAt: day.markedAt, updatedBy: day.updatedBy?.name ?? null, updatedAt: day.updatedAt } : null,
      previousDay: prev ? dayKey(prev.date) : null,
      rows: roster.map((r) => ({
        enrollmentId: r.id,
        studentId: r.student.id,
        rollNo: r.rollNo,
        name: r.student.name,
        admissionNo: r.student.admissionNo,
        status: (marks.get(r.id) ?? null) as Mark | null,
        absentBefore: absentBefore.has(r.id),
      })),
    };
  }

  async save(me: AuthUser, sectionId: string, b: { date: string; version: string | null; confirm?: boolean; takenAt?: string; marks: { enrollmentId: string; status: Mark }[] }) {
    const session = await currentSession(this.prisma, me.schoolId);
    const sec = await this.prisma.classSection.findFirst({
      where: { id: sectionId, schoolId: me.schoolId, sessionId: session.id },
      select: { id: true, grade: true, section: true, classTeacherId: true },
    });
    if (!sec) throw new NotFoundException('Class not found');
    const isMine = sec.classTeacherId === me.id;
    if (!OFFICE(me) && !isMine) throw new ForbiddenException('Only the class teacher or the office can take attendance for this class.');
    const { date, isToday } = this.pickDate(b.date, session);
    const closed = closedReason(date, await this.holidays(me.schoolId, date, date));
    // Taken on a phone without internet and sent later: a teacher may still send that day, up to 2 days late,
    // if it was taken on that day and nobody has saved the class yet (checked below). The audit row says so.
    const takenAt = b.takenAt ? new Date(b.takenAt) : null;
    const offline = !!takenAt && takenAt.getTime() <= Date.now() + 5 * 60_000 && dayKey(indiaToday(takenAt)) === b.date;
    const lateOffline = offline && !isToday && !OFFICE(me) && date.getTime() >= indiaToday().getTime() - 2 * 86_400_000;
    const lock = this.lockReason(me, session, isToday || lateOffline, closed, isMine);
    if (lock) throw new ForbiddenException(lock);

    const name = className(sec.grade, sec.section);
    return this.prisma.$transaction(async (tx) => {
      // Two people saving the same class and day wait for each other.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'att:' + sec.id + ':' + b.date}))`;

      const roster = await this.roster(tx, sec.id, date);
      const ids = new Set(roster.map((r) => r.id));
      const sent = new Map(b.marks.map((m) => [m.enrollmentId, m.status]));
      if (sent.size !== b.marks.length) throw new BadRequestException('A student is in the list twice. Reload the page.');
      if (sent.size !== ids.size || [...sent.keys()].some((id) => !ids.has(id))) {
        throw new ConflictException('The class list changed (a student joined or left). Reload the page and mark again.');
      }

      const existing = await tx.attendanceDay.findUnique({
        where: { classSectionId_date: { classSectionId: sec.id, date } },
        select: { id: true, updatedAt: true, markedBy: { select: { name: true } }, updatedBy: { select: { name: true } }, marks: { select: { enrollmentId: true, status: true } } },
      });
      if (existing && lateOffline) throw new ForbiddenException('Attendance for this day was already saved. Ask the office to change it.');
      if (existing && existing.updatedAt.toISOString() !== b.version && !b.confirm) {
        const who = existing.updatedBy?.name ?? existing.markedBy.name;
        const at = existing.updatedAt.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
        throw new ConflictException({ code: 'ALREADY_SAVED', message: `${who} already saved attendance for ${name} at ${at}. Save yours instead?` });
      }

      const c = countMarks([...sent.values()]);
      const counts = { presentCount: c.present, absentCount: c.absent, lateCount: c.late, leaveCount: c.leave };
      const day = existing
        ? await tx.attendanceDay.update({ where: { id: existing.id }, data: { ...counts, updatedById: me.id } })
        : await tx.attendanceDay.create({ data: { schoolId: me.schoolId, sessionId: session.id, classSectionId: sec.id, date, markedById: me.id, ...counts } });

      // Marks of students no longer in the list (left later) stay as they were.
      await tx.attendanceMark.deleteMany({ where: { dayId: day.id, enrollmentId: { in: [...ids] } } });
      await tx.attendanceMark.createMany({
        data: roster.map((r) => ({ schoolId: me.schoolId, dayId: day.id, enrollmentId: r.id, studentId: r.student.id, date, status: sent.get(r.id)! })),
      });

      const nameOf = new Map(roster.map((r) => [r.id, r.student.name]));
      let summary: string;
      if (!existing) {
        const away = roster.filter((r) => !['PRESENT', 'LATE'].includes(sent.get(r.id)!)).map((r) => r.student.name);
        summary = `took attendance for ${name} on ${short(date)}: ${c.present} present, ${c.absent} absent` + (away.length ? ` (${away.slice(0, 5).join(', ')}${away.length > 5 ? ` and ${away.length - 5} more` : ''})` : '');
      } else {
        const before = new Map(existing.marks.map((m) => [m.enrollmentId, m.status as Mark]));
        const changes = [...sent].filter(([id, s]) => before.get(id) !== s).map(([id, s]) => `${nameOf.get(id)} ${before.has(id) ? LABEL[before.get(id)!] : 'not marked'} → ${LABEL[s]}`);
        summary = `changed attendance for ${name} on ${short(date)}: ` + (changes.length ? changes.slice(0, 5).join('; ') + (changes.length > 5 ? ` and ${changes.length - 5} more` : '') : 'no changes');
      }
      await this.audit.log(
        { schoolId: me.schoolId, actorId: me.id, action: existing ? 'attendance.update' : 'attendance.take', entity: 'ClassSection', entityId: sec.id, summary: `${me.name} ${summary}${offline && Date.now() - takenAt!.getTime() > 120_000 ? ` (taken without internet at ${takenAt!.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })})` : ''}`, after: { date: b.date, ...counts } },
        tx,
      );
      return { ok: true, version: day.updatedAt.toISOString(), present: c.present, absent: c.absent, late: c.late, leave: c.leave };
    });
  }

  // ───────────── month report ─────────────

  async month(me: AuthUser, rawMonth?: string) {
    const session = await currentSession(this.prisma, me.schoolId);
    const today = indiaToday();
    const month = rawMonth ?? dayKey(today).slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(month)) throw new BadRequestException('Pick a month');
    const from = fromKey(month + '-01');
    const to = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 0));

    const [sections, days, studentTotals] = await Promise.all([
      this.prisma.classSection.findMany({
        where: { schoolId: me.schoolId, sessionId: session.id },
        orderBy: { sortOrder: 'asc' },
        select: { id: true, grade: true, section: true, classTeacher: { select: { name: true } }, _count: { select: { enrollments: true } } },
      }),
      this.prisma.attendanceDay.findMany({
        where: { schoolId: me.schoolId, sessionId: session.id, date: { gte: from, lte: to } },
        select: { classSectionId: true, date: true, presentCount: true, absentCount: true },
      }),
      // Whole session so far, per student, for the "below 75%" list.
      this.prisma.attendanceMark.groupBy({ by: ['studentId', 'status'], where: { schoolId: me.schoolId, day: { sessionId: session.id }, student: { status: 'ACTIVE' } }, _count: true }),
    ]);

    const per = new Map<string, { days: number; present: number; total: number }>();
    for (const d of days) {
      const p = per.get(d.classSectionId) ?? { days: 0, present: 0, total: 0 };
      p.days++; p.present += d.presentCount; p.total += d.presentCount + d.absentCount;
      per.set(d.classSectionId, p);
    }
    const classes = sections
      .filter((c) => c._count.enrollments > 0)
      .map((c) => {
        const p = per.get(c.id) ?? { days: 0, present: 0, total: 0 };
        return { id: c.id, name: className(c.grade, c.section), group: classGroup(c.grade), teacher: c.classTeacher?.name ?? null, days: p.days, pct: pct(p.present, p.total) };
      });
    const groups = GROUP_ORDER.map((g) => {
      const ids = new Set(classes.filter((c) => c.group === g).map((c) => c.id));
      const sum = [...per].filter(([id]) => ids.has(id)).reduce((a, [, p]) => ({ present: a.present + p.present, total: a.total + p.total }), { present: 0, total: 0 });
      return { name: g, pct: pct(sum.present, sum.total), classes: ids.size };
    }).filter((g) => g.classes > 0);
    const present = days.reduce((s, d) => s + d.presentCount, 0);
    const total = days.reduce((s, d) => s + d.presentCount + d.absentCount, 0);
    const best = classes.filter((c) => c.pct !== null).sort((a, b) => b.pct! - a.pct!)[0] ?? null;

    // Below 75% this session (CBSE asks for 75% to sit the board exam).
    const byStudent = new Map<string, { present: number; total: number }>();
    for (const r of studentTotals) {
      const s = byStudent.get(r.studentId) ?? { present: 0, total: 0 };
      s.total += r._count;
      if (r.status === 'PRESENT' || r.status === 'LATE') s.present += r._count;
      byStudent.set(r.studentId, s);
    }
    const lowIds = [...byStudent].filter(([, s]) => s.total >= 5 && s.present / s.total < 0.75).map(([id]) => id);
    const lowStudents = lowIds.length
      ? await this.prisma.student.findMany({
          where: { id: { in: lowIds } },
          select: { id: true, name: true, enrollments: { where: { sessionId: session.id }, select: { classSection: { select: { grade: true, section: true } } } } },
        })
      : [];
    const low = lowStudents
      .map((s) => {
        const t = byStudent.get(s.id)!;
        const c = s.enrollments[0]?.classSection;
        return { studentId: s.id, name: s.name, cls: c ? className(c.grade, c.section) : '—', pct: pct(t.present, t.total)!, days: t.total, absent: t.total - t.present };
      })
      .sort((a, b) => a.pct - b.pct);

    return {
      month,
      schoolDays: new Set(days.map((d) => dayKey(d.date))).size,
      pct: pct(present, total),
      best: best ? { name: best.name, pct: best.pct } : null,
      groups,
      classes,
      low,
    };
  }

  // ───────────── holidays ─────────────

  async listHolidays(me: AuthUser) {
    const session = await currentSession(this.prisma, me.schoolId);
    const rows = await this.prisma.holiday.findMany({ where: { schoolId: me.schoolId, sessionId: session.id }, orderBy: { date: 'asc' }, select: { id: true, date: true, name: true } });
    return { session: { name: session.name, startsOn: dayKey(session.startsOn), endsOn: dayKey(session.endsOn), status: session.status }, holidays: rows.map((h) => ({ ...h, date: dayKey(h.date) })) };
  }

  async addHoliday(me: AuthUser, b: { date: string; name: string }) {
    const session = await currentSession(this.prisma, me.schoolId);
    if (session.status === 'CLOSED') throw new ForbiddenException(`Session ${session.name} is closed. Nothing in it can be changed.`);
    const date = fromKey(b.date);
    if (date < session.startsOn || date > session.endsOn) throw new BadRequestException('This date is outside the current session.');
    if (date.getUTCDay() === 0) throw new BadRequestException('Sundays are already holidays.');
    const taken = await this.prisma.attendanceDay.count({ where: { schoolId: me.schoolId, date } });
    if (taken) throw new ConflictException(`Attendance is already taken on this day for ${taken} class${taken === 1 ? '' : 'es'}, so it cannot be a holiday.`);
    return this.prisma.$transaction(async (tx) => {
      const dup = await tx.holiday.findUnique({ where: { schoolId_date: { schoolId: me.schoolId, date } } });
      if (dup) throw new ConflictException(`${short(date)} is already a holiday (${dup.name}).`);
      const h = await tx.holiday.create({ data: { schoolId: me.schoolId, sessionId: session.id, date, name: b.name, createdById: me.id } });
      await this.audit.log({ schoolId: me.schoolId, actorId: me.id, action: 'holiday.add', entity: 'Holiday', entityId: h.id, summary: `${me.name} added holiday ${b.name} on ${short(date)}` }, tx);
      return { id: h.id };
    });
  }

  async removeHoliday(me: AuthUser, id: string) {
    const h = await this.prisma.holiday.findFirst({ where: { id, schoolId: me.schoolId }, include: { session: true } });
    if (!h) throw new NotFoundException('Holiday not found');
    if (h.session.status === 'CLOSED') throw new ForbiddenException(`Session ${h.session.name} is closed. Nothing in it can be changed.`);
    await this.prisma.$transaction(async (tx) => {
      await tx.holiday.delete({ where: { id } });
      await this.audit.log({ schoolId: me.schoolId, actorId: me.id, action: 'holiday.remove', entity: 'Holiday', entityId: id, summary: `${me.name} removed holiday ${h.name} on ${short(h.date)}` }, tx);
    });
    return { ok: true };
  }

  // ───────────── one student (profile) ─────────────

  async forStudent(schoolId: string, studentId: string) {
    const session = await this.prisma.academicSession.findFirst({ where: { schoolId, isCurrent: true } });
    if (!session) return null;
    const [counts, recent] = await Promise.all([
      this.prisma.attendanceMark.groupBy({ by: ['status'], where: { schoolId, studentId, day: { sessionId: session.id } }, _count: true }),
      this.prisma.attendanceMark.findMany({
        where: { schoolId, studentId, day: { sessionId: session.id }, status: { not: 'PRESENT' } },
        orderBy: { date: 'desc' },
        take: 8,
        select: { date: true, status: true },
      }),
    ]);
    const n = (s: Mark) => counts.find((c) => c.status === s)?._count ?? 0;
    const total = counts.reduce((s, c) => s + c._count, 0);
    return {
      days: total,
      present: n('PRESENT') + n('LATE'),
      absent: n('ABSENT') + n('LEAVE'),
      late: n('LATE'),
      leave: n('LEAVE'),
      pct: pct(n('PRESENT') + n('LATE'), total),
      recent: recent.map((r) => ({ date: dayKey(r.date), status: r.status })),
    };
  }

  /**
   * One student's month, day by day, for the parent app: each date is a mark, a closed day (Sunday / holiday),
   * "not taken" (the class did not take attendance), or in the future. Only days the student was enrolled in a class that day.
   */
  async studentMonth(schoolId: string, studentId: string, month: string) {
    const first = fromKey(month + '-01');
    const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
    const today = indiaToday();
    const [marks, hol, enr] = await Promise.all([
      this.prisma.attendanceMark.findMany({ where: { schoolId, studentId, date: { gte: first, lte: last } }, select: { date: true, status: true } }),
      this.holidays(schoolId, first, last),
      this.prisma.enrollment.findFirst({ where: { studentId, session: { isCurrent: true } }, select: { classSectionId: true, student: { select: { admittedOn: true, leftOn: true } } } }),
    ]);
    const takenDays = enr
      ? new Set((await this.prisma.attendanceDay.findMany({ where: { classSectionId: enr.classSectionId, date: { gte: first, lte: last } }, select: { date: true } })).map((d) => dayKey(d.date)))
      : new Set<string>();
    const byDay = new Map(marks.map((m) => [dayKey(m.date), m.status]));
    const days: { date: string; status: Mark | null; closed: string | null; state: 'mark' | 'closed' | 'future' | 'not-taken' | 'not-enrolled' }[] = [];
    for (let d = first; d <= last; d = new Date(d.getTime() + 86400000)) {
      const k = dayKey(d);
      const closed = closedReason(d, hol);
      const status = (byDay.get(k) ?? null) as Mark | null;
      const before = enr?.student.admittedOn && d < enr.student.admittedOn;
      const after = enr?.student.leftOn && d > enr.student.leftOn;
      const state = status ? 'mark' : closed ? 'closed' : d > today ? 'future' : before || after || !enr ? 'not-enrolled' : takenDays.has(k) ? 'not-enrolled' : 'not-taken';
      days.push({ date: k, status, closed, state });
    }
    const counted = days.filter((d) => d.status).map((d) => d.status!);
    const c = countMarks(counted);
    return { month, days, present: c.present, absent: c.absent, pct: pct(c.present, counted.length) };
  }
}
