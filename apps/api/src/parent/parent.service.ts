import { ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { className } from '@vidya/db';
import { PrismaService } from '../prisma/prisma.service';
import { PaymentsService } from '../fees/payments.service';
import { AttendanceService } from '../attendance/attendance.service';
import { clearFails, isLocked, recordFail } from '../auth/login-limiter';
import { indiaToday } from '../fees/billing';
import { closedReason, dayKey } from '../attendance/rules';
import type { ParentUser } from './parent.guard';

/** What a parent can see: only students of their school whose guardian phone is their phone. */
@Injectable()
export class ParentService {
  constructor(private prisma: PrismaService, private jwt: JwtService, private payments: PaymentsService, private attendance: AttendanceService) {}

  async login(phone: string, password: string, lang?: 'en' | 'hi') {
    const key = 'parent:' + phone;
    if (isLocked(key)) throw new HttpException('Too many wrong tries. Please wait 15 minutes.', HttpStatus.TOO_MANY_REQUESTS);
    // One phone may be a parent at more than one school; Release 1 takes the most recent login made.
    const acc = await this.prisma.parentAccount.findFirst({ where: { phone, active: true }, orderBy: { createdAt: 'desc' } });
    const ok = acc ? await bcrypt.compare(password, acc.passwordHash) : false;
    if (!acc || !ok) {
      recordFail(key);
      throw new UnauthorizedException('Phone number or password is wrong');
    }
    clearFails(key);
    await this.prisma.parentAccount.update({ where: { id: acc.id }, data: { lastLoginAt: new Date(), ...(lang ? { lang } : {}) } });
    const token = await this.jwt.signAsync({ sub: acc.id, sid: acc.schoolId, kind: 'parent' }, { expiresIn: '30d' });
    return { token, lang: lang ?? acc.lang, mustChange: acc.mustChange };
  }

  async changePassword(p: ParentUser, current: string, next: string) {
    const acc = await this.prisma.parentAccount.findUniqueOrThrow({ where: { id: p.id } });
    if (!(await bcrypt.compare(current, acc.passwordHash))) throw new UnauthorizedException('Current password is wrong');
    if (current === next) throw new ForbiddenException('Choose a new password, not the one the school gave you.');
    await this.prisma.parentAccount.update({ where: { id: p.id }, data: { passwordHash: await bcrypt.hash(next, 10), mustChange: false } });
    return { ok: true };
  }

  async setLang(p: ParentUser, lang: 'en' | 'hi') {
    await this.prisma.parentAccount.update({ where: { id: p.id }, data: { lang } });
  }

  private kids(p: ParentUser) {
    return this.prisma.student.findMany({
      where: { schoolId: p.schoolId, guardianPhone: p.phone, status: 'ACTIVE' },
      orderBy: { name: 'asc' },
      select: {
        id: true, name: true, admissionNo: true, guardianName: true,
        enrollments: { where: { session: { isCurrent: true } }, select: { id: true, rollNo: true, classSection: { select: { grade: true, section: true, classTeacher: { select: { name: true } } } } } },
      },
    });
  }

  private async mine(p: ParentUser, studentId: string) {
    const s = await this.prisma.student.findFirst({ where: { id: studentId, schoolId: p.schoolId, guardianPhone: p.phone, status: 'ACTIVE' }, select: { id: true } });
    if (!s) throw new NotFoundException('Student not found');
  }

  /** Home: school, and each child with today's attendance and fees due. */
  async me(p: ParentUser) {
    const school = await this.prisma.school.findUniqueOrThrow({ where: { id: p.schoolId }, select: { name: true, phone: true, city: true, address: true } });
    const base = { parent: { phone: p.phone, lang: p.lang, mustChange: p.mustChange }, school };
    if (p.mustChange) return { ...base, children: [] };
    const kids = await this.kids(p);
    const today = indiaToday();
    const [marks, hol] = await Promise.all([
      this.prisma.attendanceMark.findMany({ where: { schoolId: p.schoolId, studentId: { in: kids.map((k) => k.id) }, date: today }, select: { studentId: true, status: true } }),
      this.prisma.holiday.findMany({ where: { schoolId: p.schoolId, date: today }, select: { date: true, name: true } }),
    ]);
    const closed = closedReason(today, new Map(hol.map((h) => [dayKey(h.date), h.name])));
    const children = [];
    for (const k of kids) {
      const e = k.enrollments[0];
      const dues = await this.payments.dues(p.schoolId, k.id);
      children.push({
        id: k.id, name: k.name, admissionNo: k.admissionNo,
        cls: e ? className(e.classSection.grade, e.classSection.section) : null,
        today: { closed, status: marks.find((m) => m.studentId === k.id)?.status ?? null },
        dues: { totalPaise: dues.totalPaise, overdue: dues.items.some((i) => i.overdue) },
      });
    }
    return { ...base, children };
  }

  /** One child: attendance (session + chosen month day by day), fees due, receipts. */
  async child(p: ParentUser, id: string, month?: string) {
    await this.mine(p, id);
    const k = (await this.kids(p)).find((x) => x.id === id)!;
    const e = k.enrollments[0];
    const m = month && /^\d{4}-\d{2}$/.test(month) ? month : dayKey(indiaToday()).slice(0, 7);
    const [session, monthView, dues, pays] = await Promise.all([
      this.attendance.forStudent(p.schoolId, id),
      this.attendance.studentMonth(p.schoolId, id, m),
      this.payments.dues(p.schoolId, id),
      this.prisma.payment.findMany({ where: { schoolId: p.schoolId, studentId: id }, orderBy: { receivedAt: 'desc' }, take: 20, select: { id: true, receiptNo: true, amountPaise: true, mode: true, receivedAt: true, voidedAt: true } }),
    ]);
    return {
      student: { id: k.id, name: k.name, admissionNo: k.admissionNo, cls: e ? className(e.classSection.grade, e.classSection.section) : null, rollNo: e?.rollNo ?? null, classTeacher: e?.classSection.classTeacher?.name ?? null },
      attendance: { session, month: monthView },
      fees: { items: dues.items, totalPaise: dues.totalPaise, finePaise: dues.finePaise, totalInWords: dues.totalInWords, totalInWordsHi: dues.totalInWordsHi },
      receipts: pays.map((x) => ({ ...x, cancelled: !!x.voidedAt })),
    };
  }

  async receipt(p: ParentUser, paymentId: string) {
    const pay = await this.prisma.payment.findFirst({ where: { id: paymentId, schoolId: p.schoolId }, select: { studentId: true } });
    if (!pay) throw new NotFoundException('Receipt not found');
    await this.mine(p, pay.studentId).catch(() => { throw new NotFoundException('Receipt not found'); });
    return { ...(await this.payments.receipt(p.schoolId, paymentId)), studentId: pay.studentId };
  }
}
