import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, Roles, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { SchoolService } from './school.service';

const opt = z.string().trim().max(200).nullable().optional();
const SchoolPatch = z
  .object({
    name: z.string().trim().min(2).max(200).optional(),
    board: opt,
    udise: z.string().regex(/^\d{11}$/, 'UDISE+ code has 11 digits').nullable().optional(),
    phone: opt,
    email: z.email().nullable().optional(),
    address: opt,
    city: opt,
    state: opt,
    pincode: z.string().regex(/^\d{6}$/, 'PIN code has 6 digits').nullable().optional(),
  })
  .strict();

const TeacherBody = z.object({ userId: z.string().min(1).max(40).nullable() });

@Controller('school')
export class SchoolController {
  constructor(private school: SchoolService) {}

  @Get()
  get(@CurrentUser() me: AuthUser) {
    return this.school.get(me.schoolId);
  }

  @Roles('ADMIN')
  @Patch()
  update(@CurrentUser() me: AuthUser, @Body(new ZodPipe(SchoolPatch)) body: z.infer<typeof SchoolPatch>) {
    return this.school.update(me.schoolId, me.id, body);
  }

  @Get('summary')
  summary(@CurrentUser() me: AuthUser) {
    return this.school.summary(me.schoolId);
  }

  @Get('classes')
  classes(@CurrentUser() me: AuthUser, @Query('sessionId') sessionId?: string) {
    return this.school.classes(me.schoolId, sessionId);
  }

  @Roles('ADMIN')
  @Patch('classes/:id/teacher')
  setTeacher(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body(new ZodPipe(TeacherBody)) b: z.infer<typeof TeacherBody>) {
    return this.school.setClassTeacher(me, id, b.userId);
  }
}
