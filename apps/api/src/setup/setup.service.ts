import { BadRequestException, Injectable } from '@nestjs/common';
import { GRADES, gradeLabel, type Grade } from '@vidya/db';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/decorators';
import { assertOpen, currentSession } from '../common/session';
import { PrismaService } from '../prisma/prisma.service';

const SECTIONS = 'ABCDEFGH';

/** Fee bands used by the wizard. Full per-class editing comes in Fee structure (day 5). */
export const BANDS: Record<string, Grade[]> = {
  preprimary: ['Nursery', 'LKG', 'UKG'],
  primary: ['1', '2', '3', '4', '5'],
  middle: ['6', '7', '8', '9', '10'],
  senior: ['11', '12'],
};

export interface FeesInput {
  tuition: Record<keyof typeof BANDS, number>; // rupees per month
  admission: number; // rupees, one time
  transport: number; // rupees per month, 0 = no transport
  dueDay: number;
}

@Injectable()
export class SetupService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  async get(schoolId: string) {
    const [school, session, staff] = await Promise.all([
      this.prisma.school.findUniqueOrThrow({ where: { id: schoolId }, select: { name: true, city: true, board: true, setupDone: true } }),
      this.prisma.academicSession.findFirst({ where: { schoolId, isCurrent: true } }),
      this.prisma.user.findMany({ where: { schoolId, active: true }, select: { id: true, name: true, phone: true, role: true }, orderBy: { name: 'asc' } }),
    ]);
    const counts: Record<string, number> = Object.fromEntries(GRADES.map((g) => [g, 0]));
    let fees: FeesInput | null = null;
    if (session) {
      const classes = await this.prisma.classSection.groupBy({ by: ['grade'], where: { sessionId: session.id }, _count: true });
      for (const c of classes) counts[c.grade] = c._count;
      fees = await this.readFees(schoolId, session.id);
    }
    return {
      school,
      session: session && { id: session.id, name: session.name, startsOn: session.startsOn, endsOn: session.endsOn, status: session.status },
      counts,
      fees,
      staff,
    };
  }

  /** Create the current session, or change its dates. */
  async saveSession(me: AuthUser, startsOn: Date, endsOn: Date) {
    if (endsOn <= startsOn) throw new BadRequestException('The session must end after it starts');
    const name = `${startsOn.getUTCFullYear()}-${String((startsOn.getUTCFullYear() + 1) % 100).padStart(2, '0')}`;
    return this.prisma.$transaction(async (tx) => {
      const cur = await tx.academicSession.findFirst({ where: { schoolId: me.schoolId, isCurrent: true } });
      if (cur && cur.startsOn.getTime() === startsOn.getTime() && cur.endsOn.getTime() === endsOn.getTime()) return cur;
      const s = cur
        ? await tx.academicSession.update({ where: { id: cur.id }, data: { startsOn, endsOn, name } })
        : await tx.academicSession.create({ data: { schoolId: me.schoolId, name, startsOn, endsOn, isCurrent: true } });
      await tx.receiptSeries.upsert({
        where: { schoolId_sessionId: { schoolId: me.schoolId, sessionId: s.id } },
        create: { schoolId: me.schoolId, sessionId: s.id },
        update: {},
      });
      await this.audit.log(
        { schoolId: me.schoolId, actorId: me.id, action: cur ? 'session.update' : 'session.create', entity: 'AcademicSession', entityId: s.id, summary: `Session ${name} ${cur ? 'dates changed' : 'created'}` },
        tx,
      );
      return s;
    });
  }

  /**
   * Set how many sections each grade has in the current session.
   * Adds missing sections (A, B, C …) and removes extra ones, but never a section that has students.
   */
  async saveClasses(me: AuthUser, counts: Record<string, number>) {
    return this.prisma.$transaction(async (tx) => {
      const session = await currentSession(tx, me.schoolId);
      assertOpen(session);
      const existing = await tx.classSection.findMany({
        where: { sessionId: session.id },
        select: { id: true, grade: true, section: true, _count: { select: { enrollments: true, attendanceDays: true } } },
      });
      const blocked: string[] = [];
      let added = 0, removed = 0;
      for (const [gi, grade] of GRADES.entries()) {
        const want = counts[grade] ?? 0;
        const mine = existing.filter((c) => c.grade === grade);
        for (let i = 0; i < want; i++) {
          const sec = SECTIONS[i];
          if (!mine.some((c) => c.section === sec)) {
            await tx.classSection.create({ data: { schoolId: me.schoolId, sessionId: session.id, grade, section: sec, sortOrder: gi * 10 + i } });
            added++;
          }
        }
        for (const c of mine) {
          if (SECTIONS.indexOf(c.section) >= want) {
            if (c._count.enrollments > 0 || c._count.attendanceDays > 0) blocked.push(`${gradeLabel(grade)} ${c.section} (${c._count.enrollments ? `${c._count.enrollments} students` : "has attendance"})`);
            else {
              await tx.classSection.delete({ where: { id: c.id } });
              removed++;
            }
          }
        }
      }
      if (blocked.length) {
        throw new BadRequestException(`These sections have students, so they were kept: ${blocked.join(', ')}. Move the students first.`);
      }
      if (added || removed) {
        await this.audit.log(
          { schoolId: me.schoolId, actorId: me.id, action: 'classes.update', entity: 'ClassSection', summary: `Classes changed for ${session.name}: ${added} sections added, ${removed} removed` },
          tx,
        );
      }
      return { added, removed };
    });
  }

  private async readFees(schoolId: string, sessionId: string): Promise<FeesInput | null> {
    const rules = await this.prisma.feeRule.findMany({ where: { schoolId, sessionId }, include: { feeHead: true } });
    if (!rules.length) return null;
    const amt = (head: string, grade: string) => (rules.find((r) => r.feeHead.name === head && r.grade === grade)?.amountPaise ?? 0) / 100;
    return {
      tuition: Object.fromEntries(Object.entries(BANDS).map(([b, gs]) => [b, amt('Tuition', gs[0])])) as FeesInput['tuition'],
      admission: amt('Admission', '1'),
      transport: amt('Transport', '1'),
      dueDay: rules.find((r) => r.feeHead.name === 'Tuition')?.dueDay ?? 10,
    };
  }

  /** Main fees for every grade. Writes Tuition, Admission and Transport heads + one rule per grade. */
  async saveFees(me: AuthUser, f: FeesInput) {
    return this.prisma.$transaction(async (tx) => {
      const session = await currentSession(tx, me.schoolId);
      assertOpen(session);
      const head = (name: string, frequency: 'MONTHLY' | 'ONE_TIME', flags: { isTuition?: boolean; transportOnly?: boolean }, sortOrder: number) =>
        tx.feeHead.upsert({
          where: { schoolId_name: { schoolId: me.schoolId, name } },
          create: { schoolId: me.schoolId, name, frequency, sortOrder, ...flags },
          update: { active: true, ...flags },
        });
      const tuition = await head('Tuition', 'MONTHLY', { isTuition: true }, 1);
      const admission = await head('Admission', 'ONE_TIME', {}, 2);
      const transport = await head('Transport', 'MONTHLY', { transportOnly: true }, 3);

      const set = async (feeHeadId: string, grade: string, rupees: number) => {
        const amountPaise = Math.round(rupees * 100);
        await tx.feeRule.upsert({
          where: { sessionId_feeHeadId_grade: { sessionId: session.id, feeHeadId, grade } },
          create: { schoolId: me.schoolId, sessionId: session.id, feeHeadId, grade, amountPaise, dueDay: f.dueDay },
          update: { amountPaise, dueDay: f.dueDay },
        });
      };
      for (const [band, grades] of Object.entries(BANDS)) {
        for (const g of grades) {
          await set(tuition.id, g, f.tuition[band as keyof typeof BANDS]);
          await set(admission.id, g, f.admission);
          await set(transport.id, g, f.transport);
        }
      }
      await this.audit.log(
        { schoolId: me.schoolId, actorId: me.id, action: 'fees.setup', entity: 'FeeRule', summary: `Main fees set for ${session.name} (tuition, admission, transport; due on day ${f.dueDay})`, after: f as never },
        tx,
      );
      return { ok: true };
    });
  }

  async finish(me: AuthUser) {
    const session = await this.prisma.academicSession.findFirst({ where: { schoolId: me.schoolId, isCurrent: true } });
    if (!session) throw new BadRequestException('Add the session and classes first (step 2)');
    const classes = await this.prisma.classSection.count({ where: { sessionId: session.id } });
    if (!classes) throw new BadRequestException('Add at least one class (step 2)');
    await this.prisma.school.update({ where: { id: me.schoolId }, data: { setupDone: true } });
    await this.audit.log({ schoolId: me.schoolId, actorId: me.id, action: 'setup.finish', entity: 'School', entityId: me.schoolId, summary: `${me.name} finished the setup wizard` });
    return { ok: true };
  }
}
