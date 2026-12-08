import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata, UnauthorizedException, createParamDecorator } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';

export const PARENT_COOKIE = 'vidya_parent';
const ALLOW_TEMP = 'parentAllowTempPassword';

/** Route a parent may use while still on the office's temporary password (me, change password, logout, language). */
export const AllowTempPassword = () => SetMetadata(ALLOW_TEMP, true);

export interface ParentUser { id: string; schoolId: string; phone: string; mustChange: boolean; lang: string }

export const CurrentParent = createParamDecorator((_: unknown, ctx: ExecutionContext): ParentUser => ctx.switchToHttp().getRequest().parent);

/**
 * Parent routes are @Public() for the staff guard and use this guard instead.
 * The token is signed with the same secret but carries kind: 'parent', and lives in its own cookie,
 * so a parent token never opens a staff route (the staff guard looks it up in users and fails).
 */
@Injectable()
export class ParentGuard implements CanActivate {
  constructor(private reflector: Reflector, private jwt: JwtService, private prisma: PrismaService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request & { parent?: ParentUser }>();
    const token = req.cookies?.[PARENT_COOKIE];
    if (!token) throw new UnauthorizedException('Please log in');
    let p: { sub: string; sid: string; kind?: string };
    try {
      p = await this.jwt.verifyAsync(token);
    } catch {
      throw new UnauthorizedException('Your login has expired. Please log in again.');
    }
    if (p.kind !== 'parent') throw new UnauthorizedException('Please log in');
    // Looked up every time: the office can turn a parent login off and it stops at once.
    const acc = await this.prisma.parentAccount.findFirst({
      where: { id: p.sub, schoolId: p.sid, active: true },
      select: { id: true, schoolId: true, phone: true, mustChange: true, lang: true },
    });
    if (!acc) throw new UnauthorizedException('This account is not active');
    const allowTemp = this.reflector.getAllAndOverride<boolean>(ALLOW_TEMP, [ctx.getHandler(), ctx.getClass()]);
    if (acc.mustChange && !allowTemp) throw new ForbiddenException({ code: 'MUST_CHANGE', message: 'Please set your own password first.' });
    req.parent = acc;
    return true;
  }
}
