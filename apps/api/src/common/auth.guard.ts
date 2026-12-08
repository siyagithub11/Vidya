import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { IS_PUBLIC } from './decorators';

export const COOKIE = 'vidya_token';

interface TokenPayload {
  sub: string;
  sid: string; // school id
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private reflector: Reflector, private jwt: JwtService, private prisma: PrismaService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest<Request & { user?: unknown }>();
    const header = req.headers.authorization;
    const token = req.cookies?.[COOKIE] ?? (header?.startsWith('Bearer ') ? header.slice(7) : undefined);
    if (!token) throw new UnauthorizedException('Please log in');

    let payload: TokenPayload;
    try {
      payload = await this.jwt.verifyAsync<TokenPayload>(token);
    } catch {
      throw new UnauthorizedException('Your login has expired. Please log in again.');
    }

    // Look the user up every time so a removed staff member is locked out at once,
    // and a role change takes effect without waiting for the token to expire.
    const user = await this.prisma.user.findFirst({
      where: { id: payload.sub, schoolId: payload.sid, active: true },
      select: { id: true, schoolId: true, role: true, name: true },
    });
    if (!user) throw new UnauthorizedException('This account is not active');
    req.user = user;
    return true;
  }
}
