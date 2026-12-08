import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { className } from '@vidya/db';
import type { AuthUser } from '../common/decorators';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';

export interface SchoolPatch {
  name?: string;
  board?: string | null;
  udise?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
}

@Injectable()
export class SchoolService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  async get(schoolId: string) {
    const [school, sessions] = await Promise.all([
      this.prisma.school.findUniqueOrThrow({ where: { id: schoolId } }),
      this.prisma.academicSession.findMany({
        where: { schoolId },
        orderBy: { startsOn: 'desc' },
        select: { id: true, name: true, status: true, isCurrent: true, startsOn: true, endsOn: true },
      }),
    ]);
    return { school, sessions };
  }

  async update(schoolId: string, actorId: string, patch: SchoolPatch) {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.school.findUniqueOrThrow({ where: { id: schoolId } });
      const after = await tx.school.update({ where: { id: schoolId }, data: patch });
      const changed = Object.keys(patch).filter(
        (k) => before[k as keyof SchoolPatch] !== after[k as keyof SchoolPatch],
      );
      if (changed.length) {
        await this.audit.log(
          {
            schoolId,
            actorId,
            action: 'school.update',
            entity: 'School',
            entityId: schoolId,
            summary: 'School details changed: ' + changed.join(', '),
            before: Object.fromEntries(changed.map((k) => [k, before[k as keyof SchoolPatch]])),
            after: Object.fromEntries(changed.map((k) => [k, after[k as keyof SchoolPatch]])),
          },
          tx,
        );
      }
      return after;
    });
  }

  /** Classes of a session with student counts. Defaults to the current session. */
  async classes(schoolId: string, sessionId?: string) {
    const session = sessionId
      ? await this.prisma.academicSession.findFirst({ where: { id: sessionId, schoolId } })
      : await this.prisma.academicSession.findFirst({ where: { schoolId, isCurrent: true } });
    if (!session) return { session: null, classes: [] };
    const rows = await this.prisma.classSection.findMany({
      where: { schoolId, sessionId: session.id },
      orderBy: { sortOrder: 'asc' },
      select: {
        id: true,
        grade: true,
        section: true,
        classTeacher: { select: { id: true, name: true } },
        _count: { select: { enrollments: { where: { student: { status: 'ACTIVE' } } } } }, // students studying now
      },
    });
    return {
      session: { id: session.id, name: session.name, status: session.status },
      classes: rows.map((r) => ({
        id: r.id,
        name: `${r.grade}${r.grade.length <= 2 ? '' : ' '}${r.section}`,
        grade: r.grade,
        section: r.section,
        classTeacher: r.classTeacher,
        students: r._count.enrollments,
      })),
    };
  }

  async summary(schoolId: string) {
    const session = await this.prisma.academicSession.findFirst({ where: { schoolId, isCurrent: true } });
    const [students, staff, classes] = await Promise.all([
      this.prisma.student.count({ where: { schoolId, status: 'ACTIVE' } }),
      this.prisma.user.count({ where: { schoolId, active: true } }),
      session ? this.prisma.classSection.count({ where: { schoolId, sessionId: session.id } }) : 0,
    ]);
    return { session: session?.name ?? null, students, staff, classes };
  }

  /** Class teacher of a section: can take attendance for it. One teacher may have more than one class. */
  async setClassTeacher(me: AuthUser, sectionId: string, userId: string | null) {
    const sec = await this.prisma.classSection.findFirst({
      where: { id: sectionId, schoolId: me.schoolId },
      include: { session: true, classTeacher: { select: { name: true } } },
    });
    if (!sec) throw new NotFoundException('Class not found');
    if (sec.session.status === 'CLOSED') throw new ForbiddenException(`Session ${sec.session.name} is closed. Nothing in it can be changed.`);
    const user = userId ? await this.prisma.user.findFirst({ where: { id: userId, schoolId: me.schoolId, active: true }, select: { name: true, role: true } }) : null;
    if (userId && !user) throw new BadRequestException('Pick a staff member who can log in');
    if (user && user.role !== 'TEACHER' && user.role !== 'ADMIN') throw new BadRequestException('A class teacher must have the Teacher or Office role');
    const name = className(sec.grade, sec.section);
    await this.prisma.$transaction(async (tx) => {
      await tx.classSection.update({ where: { id: sec.id }, data: { classTeacherId: userId } });
      await this.audit.log(
        {
          schoolId: me.schoolId, actorId: me.id, action: 'class.teacher', entity: 'ClassSection', entityId: sec.id,
          summary: user ? `${me.name} made ${user.name} class teacher of ${name}` : `${me.name} removed ${sec.classTeacher?.name ?? 'the'} class teacher of ${name}`,
          before: { classTeacher: sec.classTeacher?.name ?? null }, after: { classTeacher: user?.name ?? null },
        },
        tx,
      );
    });
    return { ok: true };
  }
}
