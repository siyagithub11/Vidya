import { BadRequestException, Injectable } from '@nestjs/common';
import { className } from '@vidya/db';
import type { AuthUser } from '../common/decorators';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';

type Row = Record<string, unknown>;
const cell = (v: unknown) => {
  if (v == null) return '';
  const s = v instanceof Date ? v.toISOString().replace('T00:00:00.000Z', '') : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** CSV that Excel opens with Hindi names and ₹ intact (UTF-8 with BOM). */
const csv = (rows: Row[], cols: string[]) => '﻿' + [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n');
const rupees = (p: number | null | undefined) => (p == null ? '' : (p / 100).toFixed(2));

export const PARTS = ['students', 'bills', 'payments', 'attendance', 'staff', 'admissions'] as const;
export type Part = (typeof PARTS)[number];

/** Owner's copy of the school's data: one CSV per area (opens in Excel), or everything as one JSON file. Never password hashes. */
@Injectable()
export class BackupService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  private log(me: AuthUser, what: string) {
    return this.audit.log({ schoolId: me.schoolId, actorId: me.id, action: 'backup.download', entity: 'School', entityId: me.schoolId, summary: `${me.name} downloaded ${what}` });
  }

  async part(me: AuthUser, part: Part): Promise<string> {
    const schoolId = me.schoolId;
    let out: string;
    switch (part) {
      case 'students': {
        const s = await this.prisma.student.findMany({ where: { schoolId }, orderBy: { admissionNo: 'asc' }, include: { enrollments: { include: { session: true, classSection: true } } } });
        out = csv(s.map((x) => {
          const cur = x.enrollments.find((e) => e.session.isCurrent);
          return { ...x, class: cur ? className(cur.classSection.grade, cur.classSection.section) : '', rollNo: cur?.rollNo, history: x.enrollments.map((e) => `${e.session.name}: ${className(e.classSection.grade, e.classSection.section)}`).join('; ') };
        }), ['admissionNo', 'name', 'class', 'rollNo', 'dob', 'gender', 'guardianName', 'guardianPhone', 'address', 'rte', 'transport', 'status', 'admittedOn', 'leftOn', 'leftReason', 'tcNo', 'tcIssuedOn', 'history']);
        break;
      }
      case 'bills': {
        const b = await this.prisma.invoice.findMany({ where: { schoolId }, orderBy: [{ studentId: 'asc' }, { period: 'asc' }], include: { session: true, student: true, lines: { include: { feeHead: true } } } });
        out = csv(b.map((x) => ({ session: x.session.name, admissionNo: x.student.admissionNo, student: x.student.name, period: x.period, total: rupees(x.totalPaise), paid: rupees(x.paidPaise), balance: rupees(x.totalPaise - x.paidPaise), status: x.status, dueOn: x.dueOn, lines: x.lines.map((l) => `${l.feeHead.name} ${rupees(l.amountPaise)}`).join('; ') })),
          ['session', 'admissionNo', 'student', 'period', 'total', 'paid', 'balance', 'status', 'dueOn', 'lines']);
        break;
      }
      case 'payments': {
        const p = await this.prisma.payment.findMany({ where: { schoolId }, orderBy: { receivedAt: 'asc' }, include: { student: true, receivedBy: true } });
        out = csv(p.map((x) => ({ receiptNo: x.receiptNo, date: x.receivedAt.toISOString(), admissionNo: x.student.admissionNo, student: x.student.name, amount: rupees(x.amountPaise), mode: x.mode, reference: x.reference, receivedBy: x.receivedBy.name, cancelled: x.voidedAt ? 'yes' : '', cancelReason: x.voidReason, fineWaived: x.fineWaived ? 'yes' : '' })),
          ['receiptNo', 'date', 'admissionNo', 'student', 'amount', 'mode', 'reference', 'receivedBy', 'cancelled', 'cancelReason', 'fineWaived']);
        break;
      }
      case 'attendance': {
        const m = await this.prisma.attendanceMark.findMany({ where: { schoolId }, orderBy: [{ date: 'asc' }], include: { student: true, enrollment: { include: { classSection: true } } } });
        out = csv(m.map((x) => ({ date: x.date, class: className(x.enrollment.classSection.grade, x.enrollment.classSection.section), admissionNo: x.student.admissionNo, student: x.student.name, status: x.status })), ['date', 'class', 'admissionNo', 'student', 'status']);
        break;
      }
      case 'staff': {
        const u = await this.prisma.user.findMany({ where: { schoolId }, orderBy: { name: 'asc' } });
        out = csv(u as unknown as Row[], ['name', 'phone', 'email', 'role', 'active', 'lastLoginAt', 'createdAt']);
        break;
      }
      case 'admissions': {
        const a = await this.prisma.admission.findMany({ where: { schoolId }, orderBy: { createdAt: 'asc' }, include: { session: true } });
        out = csv(a.map((x) => ({ ...x, session: x.session.name })) as unknown as Row[], ['session', 'childName', 'grade', 'dob', 'gender', 'guardianName', 'motherName', 'phone', 'address', 'previousSchool', 'source', 'status', 'visitOn', 'closedReason', 'notes', 'createdAt']);
        break;
      }
      default:
        throw new BadRequestException('Pick what to download');
    }
    await this.log(me, `a backup of ${part} (CSV)`);
    return out;
  }

  /** Everything of this school, table by table, as JSON. Password hashes are left out. */
  async full(me: AuthUser) {
    const schoolId = me.schoolId;
    const w = { where: { schoolId } };
    const [school, users, sessions, classes, students, enrollments, feeHeads, feeRules, invoices, payments, receiptSeries, admissions, attendanceDays, attendanceMarks, holidays, importBatches, parentAccounts] = await Promise.all([
      this.prisma.school.findUniqueOrThrow({ where: { id: schoolId } }),
      this.prisma.user.findMany({ ...w, omit: { passwordHash: true } }),
      this.prisma.academicSession.findMany(w),
      this.prisma.classSection.findMany(w),
      this.prisma.student.findMany(w),
      this.prisma.enrollment.findMany(w),
      this.prisma.feeHead.findMany(w),
      this.prisma.feeRule.findMany(w),
      this.prisma.invoice.findMany({ ...w, include: { lines: true } }),
      this.prisma.payment.findMany({ ...w, include: { allocations: true } }),
      this.prisma.receiptSeries.findMany(w),
      this.prisma.admission.findMany(w),
      this.prisma.attendanceDay.findMany(w),
      this.prisma.attendanceMark.findMany(w),
      this.prisma.holiday.findMany(w),
      this.prisma.importBatch.findMany(w),
      this.prisma.parentAccount.findMany({ ...w, omit: { passwordHash: true } }),
    ]);
    await this.log(me, 'a full backup (JSON)');
    return { vidyaBackup: 1, madeAt: new Date().toISOString(), school, users, sessions, classes, students, enrollments, feeHeads, feeRules, invoices, payments, receiptSeries, admissions, attendanceDays, attendanceMarks, holidays, importBatches, parentAccounts };
  }
}
