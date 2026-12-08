import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { className } from '@vidya/db';
import type { AuthUser } from '../common/decorators';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { currentSession } from '../common/session';

/** 8 random digits: easy to read out on the phone or print on a slip. The parent must change it at first login. */
const tempPassword = () => String(randomInt(10_000_000, 100_000_000));
const masked = (p: string) => p.slice(0, 2) + 'xxxxxx' + p.slice(-2);

/** Office side: make, reset and turn off parent logins. */
@Injectable()
export class ParentLoginsService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  private async student(me: AuthUser, id: string) {
    const s = await this.prisma.student.findFirst({ where: { id, schoolId: me.schoolId }, select: { id: true, name: true, guardianName: true, guardianPhone: true, status: true } });
    if (!s) throw new NotFoundException('Student not found');
    return s;
  }

  private children(schoolId: string, phone: string) {
    return this.prisma.student.findMany({
      where: { schoolId, guardianPhone: phone, status: 'ACTIVE' },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, enrollments: { where: { session: { isCurrent: true } }, select: { classSection: { select: { grade: true, section: true } } } } },
    }).then((r) => r.map((s) => ({ id: s.id, name: s.name, cls: s.enrollments[0] ? className(s.enrollments[0].classSection.grade, s.enrollments[0].classSection.section) : null })));
  }

  /** The parent login for this student's parent phone (shared by brothers and sisters). */
  async forStudent(me: AuthUser, id: string) {
    const s = await this.student(me, id);
    if (!s.guardianPhone) return { phone: null, account: null, children: [] };
    const [acc, children] = await Promise.all([
      this.prisma.parentAccount.findUnique({ where: { schoolId_phone: { schoolId: me.schoolId, phone: s.guardianPhone } }, select: { active: true, mustChange: true, lastLoginAt: true, createdAt: true } }),
      this.children(me.schoolId, s.guardianPhone),
    ]);
    return { phone: s.guardianPhone, account: acc, children };
  }

  /** Make the login, or give a new temporary password. Returns the password once; it is not stored readable. */
  async makeOrReset(me: AuthUser, id: string) {
    const s = await this.student(me, id);
    if (!s.guardianPhone) throw new BadRequestException('Add the parent’s phone number to the student first.');
    if (s.status !== 'ACTIVE') throw new BadRequestException(`${s.name} has left the school.`);
    const pw = tempPassword();
    const hash = await bcrypt.hash(pw, 10);
    const children = await this.children(me.schoolId, s.guardianPhone);
    await this.prisma.$transaction(async (tx) => {
      const had = await tx.parentAccount.findUnique({ where: { schoolId_phone: { schoolId: me.schoolId, phone: s.guardianPhone! } }, select: { id: true } });
      const acc = await tx.parentAccount.upsert({
        where: { schoolId_phone: { schoolId: me.schoolId, phone: s.guardianPhone! } },
        create: { schoolId: me.schoolId, phone: s.guardianPhone!, passwordHash: hash, createdById: me.id },
        update: { passwordHash: hash, mustChange: true, active: true },
      });
      await this.audit.log({
        schoolId: me.schoolId, actorId: me.id, action: had ? 'parent.reset' : 'parent.create', entity: 'ParentAccount', entityId: acc.id,
        summary: `${me.name} ${had ? 'gave a new password for' : 'made'} the parent login ${masked(s.guardianPhone!)} (${children.map((c) => c.name).join(', ')})`,
      }, tx);
    });
    return { phone: s.guardianPhone, guardianName: s.guardianName, children, tempPassword: pw };
  }

  async setActive(me: AuthUser, id: string, active: boolean) {
    const s = await this.student(me, id);
    if (!s.guardianPhone) throw new NotFoundException('No parent login');
    const acc = await this.prisma.parentAccount.findUnique({ where: { schoolId_phone: { schoolId: me.schoolId, phone: s.guardianPhone } } });
    if (!acc) throw new NotFoundException('No parent login');
    await this.prisma.$transaction(async (tx) => {
      await tx.parentAccount.update({ where: { id: acc.id }, data: { active } });
      await this.audit.log({ schoolId: me.schoolId, actorId: me.id, action: active ? 'parent.on' : 'parent.off', entity: 'ParentAccount', entityId: acc.id, summary: `${me.name} turned ${active ? 'on' : 'off'} the parent login ${masked(acc.phone)}` }, tx);
    });
    return { active };
  }

  /** One class: each student's parent phone and whether that phone has a login. */
  async forClass(me: AuthUser, classId: string) {
    const session = await currentSession(this.prisma, me.schoolId);
    const sec = await this.prisma.classSection.findFirst({ where: { id: classId, schoolId: me.schoolId, sessionId: session.id } });
    if (!sec) throw new NotFoundException('Class not found');
    const rows = await this.prisma.enrollment.findMany({
      where: { classSectionId: sec.id, student: { status: 'ACTIVE' } },
      select: { rollNo: true, student: { select: { id: true, name: true, admissionNo: true, guardianName: true, guardianPhone: true } } },
    });
    rows.sort((a, b) => (a.rollNo ?? 9999) - (b.rollNo ?? 9999) || a.student.name.localeCompare(b.student.name));
    const phones = [...new Set(rows.map((r) => r.student.guardianPhone).filter(Boolean))] as string[];
    const accs = await this.prisma.parentAccount.findMany({ where: { schoolId: me.schoolId, phone: { in: phones } }, select: { phone: true, active: true, mustChange: true, lastLoginAt: true } });
    const by = new Map(accs.map((a) => [a.phone, a]));
    return {
      cls: className(sec.grade, sec.section),
      closed: session.status === 'CLOSED',
      rows: rows.map((r) => ({ ...r.student, rollNo: r.rollNo, account: r.student.guardianPhone ? by.get(r.student.guardianPhone) ?? null : null })),
    };
  }

  /** Make logins for every parent phone in the class that has none yet. Returns printable slips (passwords shown once). */
  async makeForClass(me: AuthUser, classId: string) {
    const c = await this.forClass(me, classId);
    const todo = [...new Map(c.rows.filter((r) => r.guardianPhone && !r.account).map((r) => [r.guardianPhone!, r])).values()];
    const slips: { phone: string; guardianName: string | null; children: { id: string; name: string; cls: string | null }[]; tempPassword: string }[] = [];
    for (const r of todo) {
      const pw = tempPassword();
      const hash = await bcrypt.hash(pw, 10);
      const created = await this.prisma.parentAccount.createMany({ data: [{ schoolId: me.schoolId, phone: r.guardianPhone!, passwordHash: hash, createdById: me.id }], skipDuplicates: true });
      if (!created.count) continue; // made by someone else a moment ago
      slips.push({ phone: r.guardianPhone!, guardianName: r.guardianName, children: await this.children(me.schoolId, r.guardianPhone!), tempPassword: pw });
    }
    if (slips.length) {
      await this.audit.log({ schoolId: me.schoolId, actorId: me.id, action: 'parent.create', entity: 'ParentAccount', summary: `${me.name} made ${slips.length} parent login${slips.length === 1 ? '' : 's'} for class ${c.cls}` });
    }
    return { cls: c.cls, slips, skippedNoPhone: c.rows.filter((r) => !r.guardianPhone).length };
  }
}
