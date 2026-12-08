import { HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { clearFails, isLocked, recordFail } from './login-limiter';

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private jwt: JwtService, private audit: AuditService) {}

  async login(phone: string, password: string, ip?: string, lang?: 'en' | 'hi') {
    if (isLocked(phone)) {
      throw new HttpException('Too many wrong tries. Please wait 15 minutes.', HttpStatus.TOO_MANY_REQUESTS);
    }
    // One phone can be staff at only one school in Release 1.
    // When a person works at two schools, add a school picker after login.
    const user = await this.prisma.user.findFirst({ where: { phone, active: true } });
    const ok = user ? await bcrypt.compare(password, user.passwordHash) : false;
    if (!user || !ok) {
      recordFail(phone);
      throw new UnauthorizedException('Phone number or password is wrong');
    }
    clearFails(phone);

    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date(), ...(lang ? { lang } : {}) } });
    await this.audit.log({
      schoolId: user.schoolId,
      actorId: user.id,
      action: 'auth.login',
      entity: 'User',
      entityId: user.id,
      summary: `${user.name} logged in`,
      ip,
    });

    const token = await this.jwt.signAsync({ sub: user.id, sid: user.schoolId });
    return { token, user: { id: user.id, name: user.name, role: user.role, lang: lang ?? user.lang } };
  }

  async me(userId: string, schoolId: string) {
    const [user, school, session] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { id: true, name: true, phone: true, role: true, lang: true },
      }),
      this.prisma.school.findUniqueOrThrow({
        where: { id: schoolId },
        select: { id: true, name: true, setupDone: true },
      }),
      this.prisma.academicSession.findFirst({
        where: { schoolId, isCurrent: true },
        select: { id: true, name: true, status: true },
      }),
    ]);
    return { user, school, session };
  }

  /** Saves the screen language of this login. Not audited: it changes nothing about school data. */
  async setLang(userId: string, lang: 'en' | 'hi') {
    await this.prisma.user.update({ where: { id: userId }, data: { lang } });
  }

  async changePassword(userId: string, schoolId: string, current: string, next: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await bcrypt.compare(current, user.passwordHash))) {
      throw new UnauthorizedException('Current password is wrong');
    }
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash: await bcrypt.hash(next, 10) } });
    await this.audit.log({
      schoolId,
      actorId: userId,
      action: 'auth.password_change',
      entity: 'User',
      entityId: userId,
      summary: `${user.name} changed their password`,
    });
    return { ok: true };
  }
}
