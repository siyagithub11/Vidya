import { Body, Controller, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, Roles, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { password, phone } from '../common/schemas';
import { StaffService } from './staff.service';

const StaffRole = z.enum(['ADMIN', 'ACCOUNTANT', 'TEACHER']);
const CreateStaff = z.object({
  name: z.string().trim().min(2).max(100),
  phone,
  email: z.email().optional(),
  role: StaffRole,
  password,
});
const ResetPassword = z.object({ password });
const UpdateStaff = z
  .object({ name: z.string().trim().min(2).max(100).optional(), role: StaffRole.optional(), active: z.boolean().optional() })
  .strict();

@Controller('staff')
export class StaffController {
  constructor(private staff: StaffService) {}

  @Roles('ADMIN')
  @Get()
  list(@CurrentUser() me: AuthUser) {
    return this.staff.list(me.schoolId);
  }

  @Roles('ADMIN')
  @Post()
  create(@CurrentUser() me: AuthUser, @Body(new ZodPipe(CreateStaff)) body: z.infer<typeof CreateStaff>) {
    return this.staff.create(me, body);
  }

  @Roles('ADMIN')
  @Patch(':id')
  update(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body(new ZodPipe(UpdateStaff)) body: z.infer<typeof UpdateStaff>) {
    return this.staff.update(me, id, body);
  }

  @Roles('ADMIN')
  @Post(':id/password')
  @HttpCode(200)
  resetPassword(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body(new ZodPipe(ResetPassword)) body: z.infer<typeof ResetPassword>) {
    return this.staff.resetPassword(me, id, body.password);
  }
}
