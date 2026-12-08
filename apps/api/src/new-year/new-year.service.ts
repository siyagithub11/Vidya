import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { className, GRADES } from '@vidya/db';
import type { AuthUser } from '../common/decorators';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { assertOpen, currentSession } from '../common/session';
import { indiaToday } from '../fees/billing';

const DAY = 86_400_000;
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const gradeIdx = (g: string) => GRADES.indexOf(g as (typeof GRADES)[number]);

/**
 * Moving to the next school year, in three steps:
 *  1. prepare: make next year's session (not current yet) with the same classes, class teachers and fee amounts;
 *  2. plan:    for each class, where each student goes next year (next class, same class, or not coming back);
 *  3. start:   next year becomes current, this year is closed (read-only).
 * Bills of the old year stay as they are: unpaid ones keep showing (with the year's name) and are paid at the counter.
 */
/** Name of the year after `cur`: "2026-27" → "2027-28". Other names: from the start year. */
export function nextSessionName(cur: string, startsOn: Date): string {
  const m = /^(\d{4})-(\d{2}|\d{4})$/.exec(cur.trim());
  const y = m ? Number(m[1]) + 1 : startsOn.getUTCFullYear();
  return `${y}-${String(y + 1).slice(-2)}`;
}

@Injectable()
export class NewYearService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  private async sessions(schoolId: string) {
    const cur = await currentSession(this.prisma, schoolId);
    const next = await this.prisma.academicSession.findFirst({ where: { schoolId, startsOn: { gt: cur.startsOn }, isCurrent: false, status: 'OPEN' }, orderBy: { startsOn: 'asc' } });
    return { cur, next };
  }

  private nextClasses(sessionId: string) {
    return this.prisma.classSection.findMany({ where: { sessionId }, orderBy: { sortOrder: 'asc' }, select: { id: true, grade: true, section: true, classTeacher: { select: { name: true } } } });
  }

  /** Where a student of this class goes by default. */
  private suggest(grade: string, section: string, next: { id: string; grade: string; section: string }[], topGrade: string) {
    if (grade === topGrade) return null; // passes out of the school
    const g = GRADES[gradeIdx(grade) + 1];
    const same = next.find((c) => c.grade === g && c.section === section);
    return (same ?? next.find((c) => c.grade === g))?.id ?? null;
  }

  async overview(me: AuthUser) {
    const { cur, next } = await this.sessions(me.schoolId);
    const classes = await this.prisma.classSection.findMany({ where: { sessionId: cur.id }, orderBy: { sortOrder: 'asc' }, select: { id: true, grade: true, section: true } });
    const active = await this.prisma.enrollment.findMany({ where: { sessionId: cur.id, student: { status: 'ACTIVE' } }, select: { studentId: true, classSectionId: true } });
    const planned = next ? new Set((await this.prisma.enrollment.findMany({ where: { sessionId: next.id }, select: { studentId: true } })).map((e) => e.studentId)) : new Set<string>();
    // A class is planned when its latest saved plan decided every student in it now
    // (a student who joined or moved in after that needs the plan saved again).
    const decidedFor = new Map<string, Set<string>>();
    if (next) {
      const plans = await this.prisma.auditLog.findMany({ where: { schoolId: me.schoolId, action: 'newyear.plan', entityId: { in: classes.map((c) => c.id) } }, orderBy: { at: 'desc' }, select: { entityId: true, after: true } });
      for (const a of plans) {
        if (!a.entityId || decidedFor.has(a.entityId)) continue;
        const ids = (a.after as { students?: string[] } | null)?.students;
        decidedFor.set(a.entityId, new Set(Array.isArray(ids) ? ids : []));
      }
    }
    const nextCls = next ? await this.nextClasses(next.id) : [];
    const fees = next ? await this.prisma.feeRule.count({ where: { sessionId: next.id } }) : 0;
    const today = indiaToday();
    return {
      current: { id: cur.id, name: cur.name, startsOn: ymd(cur.startsOn), endsOn: ymd(cur.endsOn), status: cur.status },
      nextName: next?.name ?? nextSessionName(cur.name, new Date(cur.endsOn.getTime() + DAY)),
      next: next && {
        id: next.id, name: next.name, startsOn: ymd(next.startsOn), endsOn: ymd(next.endsOn), feeRules: fees,
        classes: nextCls.map((c) => ({ id: c.id, name: className(c.grade, c.section), teacher: c.classTeacher?.name ?? null })),
        daysToStart: Math.round((next.startsOn.getTime() - today.getTime()) / DAY),
      },
      classes: classes.map((c) => {
        const ids = active.filter((e) => e.classSectionId === c.id).map((e) => e.studentId);
        const d = decidedFor.get(c.id);
        return { id: c.id, name: className(c.grade, c.section), students: ids.length, placed: ids.filter((id) => planned.has(id)).length, saved: !!d && ids.every((id) => d.has(id)) };
      }),
    };
  }

  async prepare(me: AuthUser) {
    const { cur, next } = await this.sessions(me.schoolId);
    if (next) throw new ConflictException(`Session ${next.name} is already made.`);
    const startsOn = new Date(cur.endsOn.getTime() + DAY);
    const endsOn = new Date(Date.UTC(startsOn.getUTCFullYear() + 1, startsOn.getUTCMonth(), startsOn.getUTCDate()) - DAY);
    const name = nextSessionName(cur.name, startsOn);
    if (await this.prisma.academicSession.findFirst({ where: { schoolId: me.schoolId, name } })) throw new ConflictException(`Session ${name} already exists.`);
    return this.prisma.$transaction(async (tx) => {
      const s = await tx.academicSession.create({ data: { schoolId: me.schoolId, name, startsOn, endsOn } });
      const classes = await tx.classSection.findMany({ where: { sessionId: cur.id } });
      await tx.classSection.createMany({ data: classes.map((c) => ({ schoolId: me.schoolId, sessionId: s.id, grade: c.grade, section: c.section, sortOrder: c.sortOrder, classTeacherId: c.classTeacherId })) });
      const rules = await tx.feeRule.findMany({ where: { sessionId: cur.id } });
      await tx.feeRule.createMany({ data: rules.map((r) => ({ schoolId: me.schoolId, sessionId: s.id, feeHeadId: r.feeHeadId, grade: r.grade, amountPaise: r.amountPaise, dueDay: r.dueDay })) });
      await this.audit.log({ schoolId: me.schoolId, actorId: me.id, action: 'newyear.prepare', entity: 'AcademicSession', entityId: s.id, summary: `${me.name} made session ${name} (${classes.length} classes and fee amounts copied from ${cur.name})` }, tx);
      return { id: s.id, name };
    }, { timeout: 30_000 });
  }

  /** One class of this year: each student and where they go next year (saved plan, or the suggestion). */
  async classPlan(me: AuthUser, classId: string) {
    const { cur, next } = await this.sessions(me.schoolId);
    if (!next) throw new BadRequestException('Make next year’s session first.');
    const sec = await this.prisma.classSection.findFirst({ where: { id: classId, sessionId: cur.id } });
    if (!sec) throw new NotFoundException('Class not found');
    const [rows, nextCls, top, saved] = await Promise.all([
      this.prisma.enrollment.findMany({ where: { classSectionId: sec.id, student: { status: 'ACTIVE' } }, select: { rollNo: true, student: { select: { id: true, name: true, admissionNo: true } } } }),
      this.nextClasses(next.id),
      this.prisma.classSection.findMany({ where: { sessionId: cur.id }, select: { grade: true } }),
      this.prisma.auditLog.findFirst({ where: { schoolId: me.schoolId, action: 'newyear.plan', entityId: sec.id }, orderBy: { at: 'desc' }, select: { after: true } }),
    ]);
    const ids = (saved?.after as { students?: string[] } | null)?.students;
    const decided = new Set(Array.isArray(ids) ? ids : []);
    const topGrade = top.map((t) => t.grade).sort((a, b) => gradeIdx(b) - gradeIdx(a))[0];
    const placed = new Map((await this.prisma.enrollment.findMany({ where: { sessionId: next.id, studentId: { in: rows.map((r) => r.student.id) } }, select: { studentId: true, classSectionId: true } })).map((e) => [e.studentId, e.classSectionId]));
    const dues = await this.prisma.invoice.groupBy({ by: ['studentId'], where: { studentId: { in: rows.map((r) => r.student.id) }, status: { in: ['DUE', 'PARTLY_PAID'] }, dueOn: { lte: indiaToday() } }, _sum: { totalPaise: true, paidPaise: true } });
    const due = new Map(dues.map((d) => [d.studentId, (d._sum.totalPaise ?? 0) - (d._sum.paidPaise ?? 0)]));
    const suggested = this.suggest(sec.grade, sec.section, nextCls, topGrade);
    rows.sort((a, b) => (a.rollNo ?? 9999) - (b.rollNo ?? 9999) || a.student.name.localeCompare(b.student.name));
    return {
      cls: { id: sec.id, name: className(sec.grade, sec.section), top: sec.grade === topGrade },
      next: { name: next.name, classes: nextCls.map((c) => ({ id: c.id, name: className(c.grade, c.section) })) },
      sameClassId: nextCls.find((c) => c.grade === sec.grade && c.section === sec.section)?.id ?? null,
      suggestedId: suggested,
      saved: !!saved && rows.every((r) => decided.has(r.student.id)),
      // Decided in the saved plan: keep it (no class = not coming back). New in the class since: the suggestion.
      rows: rows.map((r) => ({ ...r.student, rollNo: r.rollNo, duesPaise: due.get(r.student.id) ?? 0, to: decided.has(r.student.id) ? placed.get(r.student.id) ?? null : placed.get(r.student.id) ?? suggested })),
    };
  }

  async savePlan(me: AuthUser, classId: string, rows: { studentId: string; to: string | null }[]) {
    const { cur, next } = await this.sessions(me.schoolId);
    if (!next) throw new BadRequestException('Make next year’s session first.');
    assertOpen(next);
    const sec = await this.prisma.classSection.findFirst({ where: { id: classId, sessionId: cur.id } });
    if (!sec) throw new NotFoundException('Class not found');
    const mine = new Set((await this.prisma.enrollment.findMany({ where: { classSectionId: sec.id, student: { status: 'ACTIVE' } }, select: { studentId: true } })).map((e) => e.studentId));
    const sent = new Set(rows.map((r) => r.studentId));
    if (sent.size !== rows.length || rows.some((r) => !mine.has(r.studentId)) || [...mine].some((id) => !sent.has(id))) throw new ConflictException('The class list changed. Reload the page.');
    const nextIds = new Set((await this.nextClasses(next.id)).map((c) => c.id));
    if (rows.some((r) => r.to && !nextIds.has(r.to))) throw new BadRequestException('Pick a class of next year.');
    const name = className(sec.grade, sec.section);
    return this.prisma.$transaction(async (tx) => {
      for (const r of rows) {
        if (r.to) {
          await tx.enrollment.upsert({
            where: { studentId_sessionId: { studentId: r.studentId, sessionId: next.id } },
            create: { schoolId: me.schoolId, studentId: r.studentId, sessionId: next.id, classSectionId: r.to },
            update: { classSectionId: r.to },
          });
        } else {
          await tx.enrollment.deleteMany({ where: { studentId: r.studentId, sessionId: next.id } });
        }
      }
      const moved = rows.filter((r) => r.to).length;
      await this.audit.log({ schoolId: me.schoolId, actorId: me.id, action: 'newyear.plan', entity: 'ClassSection', entityId: sec.id, summary: `${me.name} planned next year for ${name}: ${moved} in a class for ${next.name}, ${rows.length - moved} not coming back`, after: { students: rows.map((r) => r.studentId) } }, tx);
      return { moved, leaving: rows.length - moved };
    });
  }

  async start(me: AuthUser) {
    const { cur, next } = await this.sessions(me.schoolId);
    if (!next) throw new BadRequestException('Make next year’s session first.');
    const o = await this.overview(me);
    const notSaved = o.classes.filter((c) => c.students > 0 && !c.saved);
    if (notSaved.length) throw new BadRequestException(`Plan every class first: ${notSaved.map((c) => c.name).join(', ')}.`);
    // Not earlier: until then attendance and bills still belong to this year, which Start closes.
    if (indiaToday().getTime() < next.startsOn.getTime()) throw new BadRequestException(`Session ${next.name} can start on or after ${ymd(next.startsOn)}.`);
    return this.prisma.$transaction(async (tx) => {
      // Two people pressing Start at once: only the first one closes the year.
      const closed = await tx.academicSession.updateMany({ where: { id: cur.id, isCurrent: true }, data: { isCurrent: false, status: 'CLOSED' } });
      if (closed.count !== 1) throw new ConflictException(`Session ${next.name} has already started.`);
      // Students who left after their class was planned do not go into the new year.
      await tx.enrollment.deleteMany({ where: { sessionId: next.id, student: { status: { not: 'ACTIVE' } } } });
      await tx.academicSession.update({ where: { id: next.id }, data: { isCurrent: true } });
      const placed = await tx.enrollment.count({ where: { sessionId: next.id } });
      await this.audit.log({ schoolId: me.schoolId, actorId: me.id, action: 'newyear.start', entity: 'AcademicSession', entityId: next.id, summary: `${me.name} started session ${next.name} with ${placed} students; ${cur.name} is now closed` }, tx);
      return { name: next.name, placed };
    });
  }
}
