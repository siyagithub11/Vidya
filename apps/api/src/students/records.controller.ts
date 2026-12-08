import { Body, Controller, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, Roles, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { RecordsService } from './records.service';

const LeaveBody = z.object({
  leftOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date'),
  reason: z.string().trim().min(3, 'Write the reason, e.g. Family moved to Pune').max(200),
  conduct: z.string().trim().min(2, 'Write the conduct, e.g. Good').max(60),
  issueTc: z.boolean(),
  override: z.string().trim().max(300).optional(),
});
const TcBody = z.object({ override: z.string().trim().max(300).optional() });
const RollsBody = z.object({
  rolls: z.array(z.object({ enrollmentId: z.string().min(1).max(40), rollNo: z.number().int().min(1, 'Roll numbers start at 1').max(999).nullable() })).max(300),
});

@Controller()
export class RecordsController {
  constructor(private records: RecordsService) {}

  @Roles('ADMIN')
  @Get('students/:id/leaving')
  leaving(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.records.leaving(me, id);
  }

  @Roles('ADMIN')
  @Post('students/:id/leave')
  @HttpCode(200)
  leave(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body(new ZodPipe(LeaveBody)) b: z.infer<typeof LeaveBody>) {
    return this.records.leave(me, id, b);
  }

  @Roles('ADMIN')
  @Post('students/:id/tc')
  @HttpCode(200)
  issueTc(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body(new ZodPipe(TcBody)) b: z.infer<typeof TcBody>) {
    return this.records.issueTc(me, id, b);
  }

  @Roles('ADMIN')
  @Get('students/:id/tc')
  tc(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.records.tc(me, id);
  }

  @Roles('ADMIN')
  @Post('students/:id/rejoin')
  @HttpCode(200)
  rejoin(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.records.rejoin(me, id);
  }

  @Roles('ADMIN', 'TEACHER')
  @Get('classes/:id/rolls')
  rolls(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.records.rolls(me, id);
  }

  @Roles('ADMIN')
  @Put('classes/:id/rolls')
  saveRolls(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body(new ZodPipe(RollsBody)) b: z.infer<typeof RollsBody>) {
    return this.records.saveRolls(me, id, b.rolls);
  }
}
