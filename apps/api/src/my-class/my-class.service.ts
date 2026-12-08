import { Injectable, NotFoundException } from '@nestjs/common';
import { className, monthKey } from '@vidya/db';
import type { AuthUser } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';
import { AttendanceService } from '../attendance/attendance.service';
import { currentSession } from '../common/session';
import { indiaToday } from '../fees/billing';
import { countMarks, dayKey, pct } from '../attendance/rules';

/**
 * A class teacher's own class(es): students, contact, attendance. Fees only as a status (clear / due / overdue),
 * never amounts: money stays with the office.
 */
@Injectable()
export class MyClassService {
  constructor(private prisma: PrismaService, private attendance: AttendanceService) {}

  private async feeStatus(schoolId: string, ids: string[]) {
    const today = indiaToday();
    const bills = await this.prisma.invoice.findMany({
      where: { schoolId, studentId: { in: ids }, status: { in: ['DUE', 'PARTLY_PAID'] }, period: { lte: monthKey(today) } },
      select: { studentId: true, dueOn: true },
    });
    const out = new Map<string, 'due' | 'overdue'>();
    for (const b of bills) if (out.get(b.studentId) !== 'overdue') out.set(b.studentId, b.dueOn < today ? 'overdue' : 'due');
    return (id: string) => out.get(id) ?? 'clear';
  }

  async list(me: AuthUser) {
    const session = await currentSession(this.prisma, me.schoolId);
    const secs = await this.prisma.classSection.findMany({ where: { sessionId: session.id, classTeacherId: me.id }, orderBy: { sortOrder: 'asc' }, select: { id: true, grade: true, section: true } });
    const classes = [];
    for (const s of secs) {
      const rows = await this.prisma.enrollment.findMany({
        where: { classSectionId: s.id, student: { status: 'ACTIVE' } },
        select: { rollNo: true, student: { select: { id: true, name: true, admissionNo: true, guardianName: true, guardianPhone: true, gender: true } } },
      });
      const ids = rows.map((r) => r.student.id);
      const [marks, fee] = await Promise.all([
        this.prisma.attendanceMark.groupBy({ by: ['studentId', 'status'], where: { schoolId: me.schoolId, studentId: { in: ids }, day: { sessionId: session.id } }, _count: true }),
        this.feeStatus(me.schoolId, ids),
      ]);
      rows.sort((a, b) => (a.rollNo ?? 9999) - (b.rollNo ?? 9999) || a.student.name.localeCompare(b.student.name));
      classes.push({
        id: s.id, name: className(s.grade, s.section),
        students: rows.map((r) => {
          const mine = marks.filter((m) => m.studentId === r.student.id);
          const c = countMarks(mine.flatMap((m) => Array(m._count).fill(m.status)));
          const days = mine.reduce((a, m) => a + m._count, 0);
          return { ...r.student, rollNo: r.rollNo, days, present: c.present, absent: c.absent, pct: pct(c.present, days), fees: fee(r.student.id) };
        }),
      });
    }
    return { session: session.name, classes };
  }

  async student(me: AuthUser, id: string, month?: string) {
    const session = await currentSession(this.prisma, me.schoolId);
    const e = await this.prisma.enrollment.findFirst({
      where: { studentId: id, sessionId: session.id, classSection: { classTeacherId: me.id }, student: { schoolId: me.schoolId } },
      select: { rollNo: true, classSection: { select: { grade: true, section: true } }, student: { select: { id: true, name: true, admissionNo: true, dob: true, gender: true, guardianName: true, guardianPhone: true, address: true, status: true } } },
    });
    if (!e) throw new NotFoundException('Student not found');
    const m = month && /^\d{4}-\d{2}$/.test(month) ? month : dayKey(indiaToday()).slice(0, 7);
    const [sess, monthView, fee] = await Promise.all([
      this.attendance.forStudent(me.schoolId, id),
      this.attendance.studentMonth(me.schoolId, id, m),
      this.feeStatus(me.schoolId, [id]),
    ]);
    return { student: { ...e.student, rollNo: e.rollNo, cls: className(e.classSection.grade, e.classSection.section) }, attendance: { session: sess, month: monthView }, fees: fee(id) };
  }
}
