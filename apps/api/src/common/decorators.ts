import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Role } from '@vidya/db';

export const IS_PUBLIC = 'isPublic';
export const ROLES = 'roles';

/** Route does not need login (health check, login itself). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Only these roles may call the route. OWNER is always allowed. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);

/** The logged-in user, as put on the request by AuthGuard. */
export interface AuthUser {
  id: string;
  schoolId: string;
  role: Role;
  name: string;
}

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest().user;
});

export const ClientIp = createParamDecorator((_: unknown, ctx: ExecutionContext): string | undefined => {
  const req = ctx.switchToHttp().getRequest();
  return (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0].trim() ?? req.ip;
});
