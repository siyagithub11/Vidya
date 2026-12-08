import { Body, Controller, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, Roles, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { ParentLoginsService } from './parent-logins.service';

// Staff routes (normal staff login). Owner and office only.
@Roles('ADMIN')
@Controller()
export class ParentLoginsController {
  constructor(private logins: ParentLoginsService) {}

  @Get('students/:id/parent-login')
  forStudent(@CurrentUser() me: AuthUser, @Param('id') id: string) { return this.logins.forStudent(me, id); }

  @Post('students/:id/parent-login')
  @HttpCode(200)
  make(@CurrentUser() me: AuthUser, @Param('id') id: string) { return this.logins.makeOrReset(me, id); }

  @Patch('students/:id/parent-login')
  setActive(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body(new ZodPipe(z.object({ active: z.boolean() }))) b: { active: boolean }) { return this.logins.setActive(me, id, b.active); }

  @Get('parent-logins/classes/:id')
  forClass(@CurrentUser() me: AuthUser, @Param('id') id: string) { return this.logins.forClass(me, id); }

  @Post('parent-logins/classes/:id')
  @HttpCode(200)
  makeForClass(@CurrentUser() me: AuthUser, @Param('id') id: string) { return this.logins.makeForClass(me, id); }
}
