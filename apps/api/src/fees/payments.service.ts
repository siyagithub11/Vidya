import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { className, monthKey, monthLabel, paiseInWords, paiseInWordsHi, Prisma } from '@vidya/db';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/decorators';
import { currentSession } from '../common/session';
import { PrismaService } from '../prisma/prisma.service';
import { allocate, indiaDayRange, indiaToday, lateFine } from './billing';
import { FeesService } from './fees.service';

type Tx = Prisma.TransactionClient;
type Mode = 'CASH' | 'UPI' | 'CHEQUE' | 'CARD' | 'BANK_TRANSFER';
const rs = (p: number) => '₹' + (p / 100).toLocaleString('en-IN');

@Injectable()
export class PaymentsService {
  constructor(private prisma: PrismaService, private audit: AuditService, private fees: FeesService) {}

  // ───────────── Dues of one student ─────────────

  /** Open bills up to this month, with late fine worked out for today. Makes any missing bills first. */
  private async duesIn(tx: Tx, schoolId: string, studentId: string) {
    const student = await tx.student.findFirst({
      where: { id: studentId, schoolId },
      select: {
        id: true, name: true, admissionNo: true, guardianName: true, guardianPhone: true, status: true, rte: true, transport: true,
        enrollments: { where: { session: { isCurrent: true } }, select: { classSection: { select: { grade: true, section: true } } } },
      },
    });
    if (!student) throw new NotFoundException('Student not found');
    const session = await currentSession(tx, schoolId);
    const today = indiaToday();
    if (session.status === 'OPEN' && student.status === 'ACTIVE') {
      await this.fees.makeBills(tx, schoolId, monthKey(today), [studentId]);
    }
    const school = await tx.school.findUniqueOrThrow({ where: { id: schoolId } });
    const bills = await tx.invoice.findMany({
      where: { studentId, schoolId, status: { in: ['DUE', 'PARTLY_PAID'] }, OR: [{ period: { lte: monthKey(today) } }, { period: { startsWith: 'fine-' } }] },
      orderBy: [{ dueOn: 'asc' }, { createdAt: 'asc' }],
      include: { lines: { include: { feeHead: { select: { name: true, kind: true } } } }, session: { select: { name: true } } },
    });
    const items = bills.map((b) => {
      const isFine = b.period.startsWith('fine-');
      // Fine already charged or waived on this bill is not charged again.
      const fine = isFine ? 0 : Math.max(0, lateFine(b.dueOn, today, school.lateFinePerWeekPaise, school.lateFineMaxPaise) - b.fineSettledPaise);
      return {
        invoiceId: b.id,
        period: b.period,
        label: isFine ? `Late fine · ${monthLabel(b.period.slice(-7))}` : `${monthLabel(b.period)}${b.session.name !== session.name ? ` · ${b.session.name}` : ''}`,
        lines: b.lines.map((l) => ({ name: l.feeHead.name, amountPaise: l.amountPaise })),
        totalPaise: b.totalPaise,
        paidPaise: b.paidPaise,
        balancePaise: b.totalPaise - b.paidPaise,
        dueOn: b.dueOn,
        overdue: b.dueOn < today,
        finePaise: fine,
      };
    });
    const balance = items.reduce((a, i) => a + i.balancePaise, 0);
    const fine = items.reduce((a, i) => a + i.finePaise, 0);
    const c = student.enrollments[0]?.classSection;
    return {
      student: { id: student.id, name: student.name, admissionNo: student.admissionNo, guardianName: student.guardianName, guardianPhone: student.guardianPhone, cls: c ? className(c.grade, c.section) : null, rte: student.rte, transport: student.transport },
      items,
      balancePaise: balance,
      finePaise: fine,
      totalPaise: balance + fine,
      session,
    };
  }

  async dues(schoolId: string, studentId: string) {
    const r = await this.prisma.$transaction((tx) => this.duesIn(tx, schoolId, studentId), { timeout: 30_000 });
    const { session: _s, ...rest } = r;
    return { ...rest, totalInWords: paiseInWords(r.totalPaise), totalInWordsHi: paiseInWordsHi(r.totalPaise) };
  }

  // ───────────── Collect ─────────────

  async collect(me: AuthUser, d: { studentId: string; amountPaise: number; mode: Mode; reference?: string; idempotencyKey: string; waiveFine: boolean }) {
    if (d.waiveFine && me.role !== 'OWNER' && me.role !== 'ADMIN') throw new ForbiddenException('Only the owner or office can waive a late fine');
    if (d.mode === 'CHEQUE' && !d.reference) throw new BadRequestException('Enter the cheque number');

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          // A second click, or a retry after a dropped connection, returns the first receipt instead of charging twice.
          const again = await tx.payment.findUnique({ where: { schoolId_idempotencyKey: { schoolId: me.schoolId, idempotencyKey: d.idempotencyKey } } });
          if (again) return { paymentId: again.id, receiptNo: again.receiptNo, repeated: true };

          // One collection per student at a time (two counters, same student).
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${d.studentId}))`;

          const dues = await this.duesIn(tx, me.schoolId, d.studentId);
          const fine = d.waiveFine ? 0 : dues.finePaise;
          const total = dues.balancePaise + fine;
          if (total <= 0) throw new BadRequestException('This student has no dues');
          if (d.amountPaise > total) throw new BadRequestException(`That is more than the dues of ${rs(total)}. Advance payments come later.`);

          const session = dues.session;
          const [row] = await tx.$queryRaw<{ n: number; prefix: string }[]>`
            UPDATE receipt_series SET next = next + 1
            WHERE school_id = ${me.schoolId} AND session_id = ${session.id}
            RETURNING next - 1 AS n, prefix`;
          let n = row?.n, prefix = row?.prefix;
          if (n == null) {
            await tx.receiptSeries.create({ data: { schoolId: me.schoolId, sessionId: session.id, next: 2 } });
            n = 1; prefix = 'R';
          }
          const receiptNo = `${prefix}/${session.name}/${String(n).padStart(6, '0')}`;

          const payment = await tx.payment.create({
            data: {
              schoolId: me.schoolId, studentId: d.studentId, receiptNo, amountPaise: d.amountPaise, mode: d.mode,
              reference: d.reference || null, receivedById: me.id, idempotencyKey: d.idempotencyKey, fineWaived: d.waiveFine && dues.finePaise > 0,
            },
          });

          // Each bill's late fine becomes its own bill (paid after the fee bills), so it is charged once.
          // A waived fine is kept as a WAIVED bill: it is on record, and is not charged again later.
          const order = dues.items.map((i) => ({ id: i.invoiceId, balancePaise: i.balancePaise }));
          const fined = dues.items.filter((i) => i.finePaise > 0);
          if (fined.length) {
            const fineHead = await tx.feeHead.findFirstOrThrow({ where: { schoolId: me.schoolId, kind: 'FINE' } });
            for (const i of fined) {
              const inv = await tx.invoice.create({
                data: {
                  schoolId: me.schoolId, sessionId: session.id, studentId: d.studentId, period: `fine-${receiptNo}-${i.period}`, totalPaise: i.finePaise,
                  dueOn: indiaToday(), fineOfId: i.invoiceId, status: d.waiveFine ? 'WAIVED' : 'DUE',
                  lines: { create: [{ feeHeadId: fineHead.id, amountPaise: i.finePaise }] },
                },
              });
              await tx.invoice.update({ where: { id: i.invoiceId }, data: { fineSettledPaise: { increment: i.finePaise } } });
              if (!d.waiveFine) order.push({ id: inv.id, balancePaise: i.finePaise });
            }
          }
          for (const a of allocate(d.amountPaise, order)) {
            await tx.paymentAllocation.create({ data: { paymentId: payment.id, invoiceId: a.id, amountPaise: a.amountPaise } });
            const inv = await tx.invoice.update({ where: { id: a.id }, data: { paidPaise: { increment: a.amountPaise } } });
            await tx.invoice.update({ where: { id: a.id }, data: { status: inv.paidPaise >= inv.totalPaise ? 'PAID' : 'PARTLY_PAID' } });
          }

          await this.audit.log(
            {
              schoolId: me.schoolId, actorId: me.id, action: 'payment.create', entity: 'Payment', entityId: payment.id,
              summary: `${me.name} collected ${rs(d.amountPaise)} (${d.mode.toLowerCase()}) from ${dues.student.name} · receipt ${receiptNo}${payment.fineWaived ? ` · late fine ${rs(dues.finePaise)} waived` : ''}`,
            },
            tx,
          );
          return { paymentId: payment.id, receiptNo, repeated: false };
        },
        { timeout: 30_000, maxWait: 10_000, isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
      );
    } catch (e) {
      // Two requests with the same key at the same moment: the second one hits the unique index.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const p = await this.prisma.payment.findUnique({ where: { schoolId_idempotencyKey: { schoolId: me.schoolId, idempotencyKey: d.idempotencyKey } } });
        if (p) return { paymentId: p.id, receiptNo: p.receiptNo, repeated: true };
        throw new ConflictException('Please try again');
      }
      throw e;
    }
  }

  // ───────────── Cancel a receipt (owner only) ─────────────

  async void(me: AuthUser, paymentId: string, reason: string) {
    return this.prisma.$transaction(async (tx) => {
      const p = await tx.payment.findFirst({ where: { id: paymentId, schoolId: me.schoolId }, include: { allocations: true, student: { select: { name: true } } } });
      if (!p) throw new NotFoundException('Receipt not found');
      if (p.voidedAt) throw new BadRequestException('This receipt is already cancelled');
      for (const a of p.allocations) {
        const inv = await tx.invoice.update({ where: { id: a.invoiceId }, data: { paidPaise: { decrement: a.amountPaise } } });
        await tx.invoice.update({ where: { id: a.invoiceId }, data: { status: inv.paidPaise <= 0 ? 'DUE' : 'PARTLY_PAID' } });
      }
      // Fines this receipt charged (or waived) go away with it, and the fee bills can be fined again.
      // A fine that another live receipt has already paid part of stays as it is.
      const fines = await tx.invoice.findMany({
        where: { schoolId: me.schoolId, period: { startsWith: `fine-${p.receiptNo}-` } },
        include: { allocations: { where: { payment: { voidedAt: null, id: { not: p.id } } }, select: { id: true } } },
      });
      for (const f of fines) {
        if (f.allocations.length) continue;
        await tx.invoice.update({ where: { id: f.id }, data: { status: 'WAIVED' } });
        if (f.fineOfId) await tx.invoice.update({ where: { id: f.fineOfId }, data: { fineSettledPaise: { decrement: f.totalPaise } } });
      }
      await tx.payment.update({ where: { id: p.id }, data: { voidedAt: new Date(), voidReason: reason, voidedById: me.id } });
      await this.audit.log(
        { schoolId: me.schoolId, actorId: me.id, action: 'payment.void', entity: 'Payment', entityId: p.id, summary: `${me.name} cancelled receipt ${p.receiptNo} (${rs(p.amountPaise)}, ${p.student.name}). Reason: ${reason}` },
        tx,
      );
      return { ok: true };
    });
  }

  // ───────────── Receipt ─────────────

  async receipt(schoolId: string, id: string) {
    const p = await this.prisma.payment.findFirst({
      where: { id, schoolId },
      include: {
        school: { select: { name: true, address: true, city: true, state: true, phone: true, udise: true } },
        receivedBy: { select: { name: true } },
        student: {
          select: {
            name: true, admissionNo: true, guardianName: true,
            enrollments: { where: { session: { isCurrent: true } }, select: { classSection: { select: { grade: true, section: true } } } },
          },
        },
        allocations: { include: { invoice: { include: { lines: { include: { feeHead: { select: { name: true } } } } } } } },
      },
    });
    if (!p) throw new NotFoundException('Receipt not found');
    const c = p.student.enrollments[0]?.classSection;
    const balanceAfter = await this.prisma.invoice.aggregate({
      where: { studentId: p.studentId, status: { in: ['DUE', 'PARTLY_PAID'] }, OR: [{ period: { lte: monthKey(indiaToday()) } }, { period: { startsWith: 'fine-' } }] },
      _sum: { totalPaise: true, paidPaise: true },
    });
    return {
      id: p.id, receiptNo: p.receiptNo, amountPaise: p.amountPaise, amountInWords: paiseInWords(p.amountPaise), amountInWordsHi: paiseInWordsHi(p.amountPaise), mode: p.mode, reference: p.reference,
      receivedAt: p.receivedAt, receivedBy: p.receivedBy.name, voidedAt: p.voidedAt, voidReason: p.voidReason, fineWaived: p.fineWaived,
      school: p.school,
      student: { name: p.student.name, admissionNo: p.student.admissionNo, guardianName: p.student.guardianName, cls: c ? className(c.grade, c.section) : null },
      items: p.allocations.map((a) => ({
        label: a.invoice.period.startsWith('fine-') ? `Late fine · ${monthLabel(a.invoice.period.slice(-7))}` : monthLabel(a.invoice.period),
        lines: a.invoice.lines.map((l) => ({ name: l.feeHead.name, amountPaise: l.amountPaise })),
        billPaise: a.invoice.totalPaise,
        paidNowPaise: a.amountPaise,
      })),
      stillDuePaise: (balanceAfter._sum.totalPaise ?? 0) - (balanceAfter._sum.paidPaise ?? 0),
    };
  }

  // ───────────── Day book and dues list ─────────────

  /** Every receipt of one day (India time), with totals by mode. Cancelled receipts are listed but not counted. */
  async dayBook(schoolId: string, day: string) {
    const [from, to] = indiaDayRange(day);
    const rows = await this.prisma.payment.findMany({
      where: { schoolId, receivedAt: { gte: from, lt: to } },
      orderBy: { receivedAt: 'asc' },
      select: {
        id: true, receiptNo: true, amountPaise: true, mode: true, reference: true, receivedAt: true, voidedAt: true,
        student: { select: { id: true, name: true, admissionNo: true } }, receivedBy: { select: { name: true } },
      },
    });
    const live = rows.filter((r) => !r.voidedAt);
    const byMode: Record<string, number> = {};
    for (const r of live) byMode[r.mode] = (byMode[r.mode] ?? 0) + r.amountPaise;
    return { day, totalPaise: live.reduce((a, r) => a + r.amountPaise, 0), count: live.length, byMode, rows };
  }

  async summary(schoolId: string) {
    const session = await currentSession(this.prisma, schoolId);
    const today = indiaToday();
    const [from, to] = indiaDayRange(today.toISOString().slice(0, 10));
    const month = monthKey(today);
    const [todayAgg, overdue, thisMonth] = await Promise.all([
      this.prisma.payment.aggregate({ where: { schoolId, voidedAt: null, receivedAt: { gte: from, lt: to } }, _sum: { amountPaise: true }, _count: true }),
      this.prisma.$queryRaw<{ due: bigint | null; students: bigint }[]>`
        SELECT SUM(total_paise - paid_paise) AS due, COUNT(DISTINCT student_id) AS students
        FROM invoices WHERE school_id = ${schoolId}
          AND status IN ('DUE','PARTLY_PAID') AND due_on < ${today}`,
      this.prisma.invoice.aggregate({ where: { schoolId, sessionId: session.id, period: month, status: { not: 'WAIVED' } }, _sum: { totalPaise: true, paidPaise: true } }),
    ]);
    const billed = thisMonth._sum.totalPaise ?? 0;
    return {
      session: session.name,
      billedThrough: session.billedThrough,
      month,
      collectedTodayPaise: todayAgg._sum.amountPaise ?? 0,
      receiptsToday: todayAgg._count,
      overduePaise: Number(overdue[0]?.due ?? 0),
      overdueStudents: Number(overdue[0]?.students ?? 0),
      monthBilledPaise: billed,
      monthPaidPct: billed ? Math.round(((thisMonth._sum.paidPaise ?? 0) / billed) * 100) : null,
    };
  }

  /** Students who owe money for bills up to this month, biggest first. */
  async outstanding(schoolId: string, q: { classId?: string; overdueOnly: boolean; q?: string; page: number; pageSize: number }) {
    const session = await currentSession(this.prisma, schoolId);
    const today = indiaToday();
    const month = monthKey(today);
    const search = q.q?.trim() ? `%${q.q.trim()}%` : null;
    const where = Prisma.sql`
      i.school_id = ${schoolId} AND i.status IN ('DUE','PARTLY_PAID') AND (i.period <= ${month} OR i.period LIKE 'fine-%')
      ${q.overdueOnly ? Prisma.sql`AND i.due_on < ${today}` : Prisma.empty}
      ${q.classId ? Prisma.sql`AND e.class_section_id = ${q.classId}` : Prisma.empty}
      ${search ? Prisma.sql`AND (s.name ILIKE ${search} OR s.admission_no ILIKE ${search} OR s.guardian_phone LIKE ${search})` : Prisma.empty}`;
    const from = Prisma.sql`
      FROM invoices i
      JOIN students s ON s.id = i.student_id
      LEFT JOIN enrollments e ON e.student_id = s.id AND e.session_id = ${session.id}`;
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<{ id: string; name: string; admission_no: string; guardian_name: string | null; guardian_phone: string | null; grade: string | null; section: string | null; due: bigint; oldest: Date; part: boolean }[]>`
        SELECT s.id, s.name, s.admission_no, s.guardian_name, s.guardian_phone, c.grade, c.section,
               SUM(i.total_paise - i.paid_paise) AS due, MIN(i.due_on) AS oldest, BOOL_OR(i.paid_paise > 0) AS part
        ${from} LEFT JOIN class_sections c ON c.id = e.class_section_id
        WHERE ${where}
        GROUP BY s.id, c.grade, c.section
        HAVING SUM(i.total_paise - i.paid_paise) > 0
        ORDER BY due DESC, s.name ASC
        LIMIT ${q.pageSize} OFFSET ${(q.page - 1) * q.pageSize}`,
      this.prisma.$queryRaw<{ students: bigint; due: bigint | null }[]>`
        SELECT COUNT(*) AS students, SUM(due) AS due FROM (
          SELECT SUM(i.total_paise - i.paid_paise) AS due ${from} WHERE ${where}
          GROUP BY s.id HAVING SUM(i.total_paise - i.paid_paise) > 0) t`,
    ]);
    return {
      total: Number(totals[0]?.students ?? 0),
      totalDuePaise: Number(totals[0]?.due ?? 0),
      page: q.page,
      pageSize: q.pageSize,
      items: rows.map((r) => ({
        id: r.id, name: r.name, admissionNo: r.admission_no, guardianName: r.guardian_name, guardianPhone: r.guardian_phone,
        cls: r.grade ? className(r.grade, r.section!) : null,
        duePaise: Number(r.due),
        oldestDueOn: r.oldest,
        status: r.oldest < today ? (r.part ? 'PART_OVERDUE' : 'OVERDUE') : r.part ? 'PART' : 'DUE',
      })),
    };
  }
}
