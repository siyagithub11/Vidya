import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { GRADES, monthKey, monthLabel, monthsBetween, type Prisma } from '@vidya/db';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/decorators';
import { assertOpen, currentSession } from '../common/session';
import { PrismaService } from '../prisma/prisma.service';
import { billLines, indiaToday, type BillStudent, type HeadRule } from './billing';

type Tx = Prisma.TransactionClient;
type Frequency = 'MONTHLY' | 'QUARTERLY' | 'ANNUAL' | 'ONE_TIME';

@Injectable()
export class FeesService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  // ───────────── Fee structure ─────────────

  async structure(schoolId: string) {
    const session = await currentSession(this.prisma, schoolId);
    const [school, heads, rules, grades] = await Promise.all([
      this.prisma.school.findUniqueOrThrow({ where: { id: schoolId }, select: { lateFinePerWeekPaise: true, lateFineMaxPaise: true, siblingDiscountPct: true } }),
      this.prisma.feeHead.findMany({ where: { schoolId, kind: 'CHARGE', active: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
      this.prisma.feeRule.findMany({ where: { schoolId, sessionId: session.id } }),
      this.prisma.classSection.findMany({ where: { sessionId: session.id }, distinct: ['grade'], select: { grade: true } }),
    ]);
    const gradeList = GRADES.filter((g) => grades.some((x) => x.grade === g));
    return {
      session: { id: session.id, name: session.name, status: session.status, billedThrough: session.billedThrough },
      grades: gradeList,
      heads: heads.map((h) => ({
        id: h.id, name: h.name, frequency: h.frequency, transportOnly: h.transportOnly, isTuition: h.isTuition,
        amounts: Object.fromEntries(gradeList.map((g) => [g, rules.find((r) => r.feeHeadId === h.id && r.grade === g)?.amountPaise ?? 0])),
      })),
      settings: {
        dueDay: rules[0]?.dueDay ?? 10,
        lateFinePerWeekPaise: school.lateFinePerWeekPaise,
        lateFineMaxPaise: school.lateFineMaxPaise,
        siblingDiscountPct: school.siblingDiscountPct,
      },
    };
  }

  async addHead(me: AuthUser, d: { name: string; frequency: Frequency; transportOnly: boolean; isTuition: boolean }) {
    if (await this.prisma.feeHead.findFirst({ where: { schoolId: me.schoolId, name: { equals: d.name, mode: 'insensitive' } } })) {
      throw new ConflictException(`A fee head called “${d.name}” already exists`);
    }
    const max = await this.prisma.feeHead.aggregate({ where: { schoolId: me.schoolId }, _max: { sortOrder: true } });
    const h = await this.prisma.feeHead.create({ data: { schoolId: me.schoolId, ...d, sortOrder: (max._max.sortOrder ?? 0) + 1 } });
    await this.audit.log({ schoolId: me.schoolId, actorId: me.id, action: 'fees.head_create', entity: 'FeeHead', entityId: h.id, summary: `${me.name} added fee head “${h.name}” (${h.frequency.toLowerCase()})` });
    return h;
  }

  async updateHead(me: AuthUser, id: string, d: Partial<{ name: string; frequency: Frequency; transportOnly: boolean; isTuition: boolean; active: boolean }>) {
    const h = await this.prisma.feeHead.findFirst({ where: { id, schoolId: me.schoolId, kind: 'CHARGE' } });
    if (!h) throw new NotFoundException('Fee head not found');
    const after = await this.prisma.feeHead.update({ where: { id }, data: d });
    await this.audit.log({
      schoolId: me.schoolId, actorId: me.id, action: 'fees.head_update', entity: 'FeeHead', entityId: id,
      summary: d.active === false ? `${me.name} removed fee head “${h.name}”` : `${me.name} changed fee head “${h.name}”`,
      before: { name: h.name, frequency: h.frequency, transportOnly: h.transportOnly, isTuition: h.isTuition, active: h.active },
      after: { name: after.name, frequency: after.frequency, transportOnly: after.transportOnly, isTuition: after.isTuition, active: after.active },
    });
    return after;
  }

  /** Set a head's amount per grade (paise). Bills already made keep their old amounts. */
  async setAmounts(me: AuthUser, headId: string, amounts: Record<string, number>) {
    return this.prisma.$transaction(async (tx) => {
      const session = await currentSession(tx, me.schoolId);
      assertOpen(session);
      const h = await tx.feeHead.findFirst({ where: { id: headId, schoolId: me.schoolId, kind: 'CHARGE' } });
      if (!h) throw new NotFoundException('Fee head not found');
      const existing = await tx.feeRule.findMany({ where: { sessionId: session.id, feeHeadId: headId } });
      const anyRule = await tx.feeRule.findFirst({ where: { sessionId: session.id } });
      const changes: string[] = [];
      for (const [grade, amountPaise] of Object.entries(amounts)) {
        const old = existing.find((r) => r.grade === grade);
        if ((old?.amountPaise ?? 0) === amountPaise) continue;
        await tx.feeRule.upsert({
          where: { sessionId_feeHeadId_grade: { sessionId: session.id, feeHeadId: headId, grade } },
          create: { schoolId: me.schoolId, sessionId: session.id, feeHeadId: headId, grade, amountPaise, dueDay: anyRule?.dueDay ?? 10 },
          update: { amountPaise },
        });
        changes.push(`${/^\d+$/.test(grade) ? 'Class ' + grade : grade}: ₹${((old?.amountPaise ?? 0) / 100).toLocaleString('en-IN')} → ₹${(amountPaise / 100).toLocaleString('en-IN')}`);
      }
      if (changes.length) {
        await this.audit.log(
          { schoolId: me.schoolId, actorId: me.id, action: 'fees.amounts', entity: 'FeeHead', entityId: headId, summary: `${me.name} changed ${h.name} for ${session.name}: ${changes.join(', ')}` },
          tx,
        );
      }
      return { changed: changes.length };
    });
  }

  async saveSettings(me: AuthUser, d: { dueDay: number; lateFinePerWeekPaise: number; lateFineMaxPaise: number; siblingDiscountPct: number }) {
    return this.prisma.$transaction(async (tx) => {
      const session = await currentSession(tx, me.schoolId);
      const before = await tx.school.findUniqueOrThrow({ where: { id: me.schoolId } });
      await tx.school.update({
        where: { id: me.schoolId },
        data: { lateFinePerWeekPaise: d.lateFinePerWeekPaise, lateFineMaxPaise: d.lateFineMaxPaise, siblingDiscountPct: d.siblingDiscountPct },
      });
      await tx.feeRule.updateMany({ where: { sessionId: session.id }, data: { dueDay: d.dueDay } });
      await this.audit.log(
        {
          schoolId: me.schoolId, actorId: me.id, action: 'fees.settings', entity: 'School', entityId: me.schoolId,
          summary: `${me.name} changed fee rules: due on day ${d.dueDay}, late fine ₹${d.lateFinePerWeekPaise / 100}/week up to ₹${d.lateFineMaxPaise / 100}, sibling discount ${d.siblingDiscountPct}%`,
          before: { lateFinePerWeekPaise: before.lateFinePerWeekPaise, lateFineMaxPaise: before.lateFineMaxPaise, siblingDiscountPct: before.siblingDiscountPct },
          after: d,
        },
        tx,
      );
      return { ok: true };
    });
  }

  // ───────────── Making bills ─────────────

  /** Concession and fine heads are created on first use. */
  private async systemHeads(tx: Tx, schoolId: string) {
    const up = (name: string, kind: 'CONCESSION' | 'FINE') =>
      tx.feeHead.upsert({ where: { schoolId_name: { schoolId, name } }, create: { schoolId, name, frequency: 'ONE_TIME', kind, sortOrder: 900 }, update: {} });
    const [sibling, rte, fine] = [await up('Sibling discount', 'CONCESSION'), await up('RTE concession', 'CONCESSION'), await up('Late fine', 'FINE')];
    return { siblingHeadId: sibling.id, rteHeadId: rte.id, fineHeadId: fine.id };
  }

  /**
   * Make every missing bill up to `upTo` ("2026-12") for the given students (all active students when omitted).
   * Safe to run again: a student's bill for a month is made once (unique per student + session + month).
   */
  async makeBills(tx: Tx, schoolId: string, upTo: string, studentIds?: string[]) {
    const session = await currentSession(tx, schoolId);
    assertOpen(session);
    const start = monthKey(session.startsOn);
    const end = monthKey(session.endsOn);
    const last = upTo > end ? end : upTo;
    if (last < start) return { bills: 0, through: last };
    const months = monthsBetween(start, last);

    const [school, heads, rules, sys] = await Promise.all([
      tx.school.findUniqueOrThrow({ where: { id: schoolId } }),
      tx.feeHead.findMany({ where: { schoolId, kind: 'CHARGE', active: true } }),
      tx.feeRule.findMany({ where: { sessionId: session.id } }),
      this.systemHeads(tx, schoolId),
    ]);
    const dueDay = rules[0]?.dueDay ?? 10;

    const enrollments = await tx.enrollment.findMany({
      where: { sessionId: session.id, student: { status: 'ACTIVE' }, ...(studentIds ? { studentId: { in: studentIds } } : {}) },
      select: {
        classSection: { select: { grade: true } },
        student: { select: { id: true, rte: true, transport: true, guardianPhone: true, admittedOn: true, importBatchId: true } },
      },
    });
    if (!enrollments.length) return { bills: 0, through: last };

    // Families: parent phones shared by 2+ active students in this session.
    const phones = enrollments.map((e) => e.student.guardianPhone).filter((p): p is string => !!p);
    const counts = await tx.student.groupBy({ by: ['guardianPhone'], where: { schoolId, status: 'ACTIVE', guardianPhone: { in: phones } }, _count: true });
    const family = new Set(counts.filter((c) => c._count > 1).map((c) => c.guardianPhone));

    // A month already billed in any session is not billed again (a year that ends mid-month).
    const have = new Set(
      (await tx.invoice.findMany({
        where: { schoolId, studentId: { in: enrollments.map((e) => e.student.id) }, period: { in: months } },
        select: { studentId: true, period: true },
      })).map((i) => i.studentId + '|' + i.period),
    );

    const invoices: Prisma.InvoiceCreateManyInput[] = [];
    const lines: Prisma.InvoiceLineCreateManyInput[] = [];
    for (const e of enrollments) {
      const s = e.student;
      const admittedThisSession = !!s.admittedOn && s.admittedOn >= session.startsOn;
      const st: BillStudent = {
        id: s.id, rte: s.rte, transport: s.transport,
        hasSibling: !!s.guardianPhone && family.has(s.guardianPhone),
        newAdmission: admittedThisSession && !s.importBatchId,
        firstMonth: admittedThisSession && !s.importBatchId ? monthKey(s.admittedOn!) : start,
      };
      const headRules: HeadRule[] = heads.map((h) => ({
        feeHeadId: h.id, name: h.name, frequency: h.frequency, transportOnly: h.transportOnly, isTuition: h.isTuition,
        amountPaise: rules.find((r) => r.feeHeadId === h.id && r.grade === e.classSection.grade)?.amountPaise ?? 0,
      }));
      for (const m of months) {
        if (have.has(s.id + '|' + m)) continue;
        const l = billLines(st, m, start, headRules, { siblingPct: school.siblingDiscountPct, siblingHeadId: sys.siblingHeadId, rteHeadId: sys.rteHeadId });
        if (!l.length) continue;
        const total = l.reduce((a, x) => a + x.amountPaise, 0);
        const id = randomUUID();
        const [y, mo] = m.split('-').map(Number);
        invoices.push({
          id, schoolId, sessionId: session.id, studentId: s.id, period: m, totalPaise: Math.max(0, total),
          status: total <= 0 ? 'WAIVED' : 'DUE', dueOn: new Date(Date.UTC(y, mo - 1, Math.min(dueDay, 28))),
        });
        for (const x of l) lines.push({ invoiceId: id, feeHeadId: x.feeHeadId, amountPaise: x.amountPaise });
      }
    }
    for (let i = 0; i < invoices.length; i += 5000) await tx.invoice.createMany({ data: invoices.slice(i, i + 5000) });
    for (let i = 0; i < lines.length; i += 5000) await tx.invoiceLine.createMany({ data: lines.slice(i, i + 5000) });
    return { bills: invoices.length, through: last };
  }

  /**
   * What a child admitted today would pay on the first bill (this month), using the same rules as real bills.
   * Used by the admission form; nothing is saved.
   */
  async previewFirstBill(schoolId: string, d: { grade: string; rte: boolean; transport: boolean; phone?: string }) {
    const session = await currentSession(this.prisma, schoolId);
    const month = monthKey(indiaToday());
    const [school, heads, rules, sibling] = await Promise.all([
      this.prisma.school.findUniqueOrThrow({ where: { id: schoolId } }),
      this.prisma.feeHead.findMany({ where: { schoolId, kind: 'CHARGE', active: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
      this.prisma.feeRule.findMany({ where: { sessionId: session.id, grade: d.grade } }),
      d.phone ? this.prisma.student.count({ where: { schoolId, status: 'ACTIVE', guardianPhone: d.phone } }) : 0,
    ]);
    const headRules: HeadRule[] = heads.map((h) => ({
      feeHeadId: h.id, name: h.name, frequency: h.frequency, transportOnly: h.transportOnly, isTuition: h.isTuition,
      amountPaise: rules.find((r) => r.feeHeadId === h.id)?.amountPaise ?? 0,
    }));
    const st: BillStudent = { id: 'preview', rte: d.rte, transport: d.transport, hasSibling: sibling > 0, newAdmission: true, firstMonth: month };
    const lines = billLines(st, month, monthKey(session.startsOn), headRules, { siblingPct: school.siblingDiscountPct, siblingHeadId: 'sibling', rteHeadId: 'rte' });
    return { month, lines: lines.map((l) => ({ name: l.name, amountPaise: l.amountPaise })), totalPaise: Math.max(0, lines.reduce((a, l) => a + l.amountPaise, 0)) };
  }

  /** "Make bills up to <month>" for the whole school. */
  async generate(me: AuthUser, upTo?: string) {
    const target = upTo ?? monthKey(indiaToday());
    return this.prisma.$transaction(
      async (tx) => {
        const session = await currentSession(tx, me.schoolId);
        const r = await this.makeBills(tx, me.schoolId, target);
        if (!session.billedThrough || r.through > session.billedThrough) {
          await tx.academicSession.update({ where: { id: session.id }, data: { billedThrough: r.through } });
        }
        await this.audit.log(
          { schoolId: me.schoolId, actorId: me.id, action: 'fees.bills', entity: 'Invoice', summary: `${me.name} made bills up to ${monthLabel(r.through)}: ${r.bills} new bills` },
          tx,
        );
        return r;
      },
      { timeout: 180_000, maxWait: 10_000 },
    );
  }

  /** Throws if the given month is not inside the current session. */
  async assertMonthInSession(schoolId: string, month: string) {
    const s = await currentSession(this.prisma, schoolId);
    if (month < monthKey(s.startsOn) || month > monthKey(s.endsOn)) {
      throw new BadRequestException(`Pick a month inside session ${s.name}`);
    }
  }
}
