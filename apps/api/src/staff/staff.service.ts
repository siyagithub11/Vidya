import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Role } from '@vidya/db';
import bcrypt from 'bcryptjs';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/decorators';
import { PrismaService } from '../prisma/prisma.service';

const select = { id: true, name: true, phone: true, email: true, role: true, active: true, lastLoginAt: true } as const;

@Injectable()
export class StaffService {
  constructor(private prisma: PrismaService, private audit: AuditService) {}

  list(schoolId: string) {
    return this.prisma.user.findMany({ where: { schoolId }, orderBy: [{ active: 'desc' }, { name: 'asc' }], select });
  }

  async create(me: AuthUser, data: { name: string; phone: string; email?: string; role: Role; password: string }) {
    if (data.role === 'OWNER') throw new ForbiddenException('A school has one owner. Add this person as Admin.');
    const exists = await this.prisma.user.findFirst({ where: { phone: data.phone } });
    if (exists) throw new ConflictException('This phone number already has a Vidya account');

    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          schoolId: me.schoolId,
          name: data.name,
          phone: data.phone,
          email: data.email,
          role: data.role,
          passwordHash: await bcrypt.hash(data.password, 10),
        },
        select,
      });
      await this.audit.log(
        {
          schoolId: me.schoolId,
          actorId: me.id,
          action: 'staff.create',
          entity: 'User',
          entityId: user.id,
          summary: `${me.name} added ${user.name} as ${user.role.toLowerCase()}`,
          after: { name: user.name, phone: user.phone, role: user.role },
        },
        tx,
      );
      return user;
    });
  }

  async resetPassword(me: AuthUser, id: string, password: string) {
    const target = await this.prisma.user.findFirst({ where: { id, schoolId: me.schoolId } });
    if (!target) throw new NotFoundException('Staff member not found');
    if (target.role === 'OWNER' && me.id !== target.id) throw new ForbiddenException('Only the owner can change the owner password');
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data: { passwordHash: await bcrypt.hash(password, 10) } });
      await this.audit.log(
        { schoolId: me.schoolId, actorId: me.id, action: 'staff.password_reset', entity: 'User', entityId: id, summary: `${me.name} reset the password of ${target.name}` },
        tx,
      );
    });
    return { ok: true };
  }

  async update(me: AuthUser, id: string, patch: { role?: Role; active?: boolean; name?: string }) {
    const target = await this.prisma.user.findFirst({ where: { id, schoolId: me.schoolId } });
    if (!target) throw new NotFoundException('Staff member not found');
    if (target.role === 'OWNER') throw new ForbiddenException('The owner account cannot be changed here');
    if (patch.role === 'OWNER') throw new BadRequestException('A school has one owner');
    if (target.id === me.id && patch.active === false) throw new BadRequestException('You cannot remove yourself');

    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({ where: { id }, data: patch, select });
      const parts: string[] = [];
      if (patch.role && patch.role !== target.role) parts.push(`role ${target.role} → ${patch.role}`);
      if (patch.active !== undefined && patch.active !== target.active) parts.push(patch.active ? 'turned on' : 'turned off');
      if (patch.name && patch.name !== target.name) parts.push(`name changed`);
      await this.audit.log(
        {
          schoolId: me.schoolId,
          actorId: me.id,
          action: 'staff.update',
          entity: 'User',
          entityId: id,
          summary: `${me.name} changed ${target.name}: ${parts.join(', ') || 'no change'}`,
          before: { role: target.role, active: target.active, name: target.name },
          after: { role: user.role, active: user.active, name: user.name },
        },
        tx,
      );
      return user;
    });
  }
}
