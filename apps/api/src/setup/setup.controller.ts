import { Body, Controller, Get, HttpCode, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { GRADES } from '@vidya/db';
import { CurrentUser, Roles, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { SetupService } from './setup.service';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-04-01').transform((s) => new Date(s + 'T00:00:00Z'));
const SessionBody = z.object({ startsOn: isoDate, endsOn: isoDate });
const ClassesBody = z.object({
  counts: z.partialRecord(z.enum(GRADES), z.number().int().min(0, 'At least 0').max(8, 'At most 8 sections')),
});
const rupees = z.number().min(0, 'Cannot be negative').max(10_00_000, 'Too large');
const FeesBody = z.object({
  tuition: z.object({ preprimary: rupees, primary: rupees, middle: rupees, senior: rupees }),
  admission: rupees,
  transport: rupees,
  dueDay: z.number().int().min(1).max(28, 'Pick a day from 1 to 28'),
});

@Controller('setup')
@Roles('ADMIN')
export class SetupController {
  constructor(private setup: SetupService) {}

  @Get()
  get(@CurrentUser() me: AuthUser) {
    return this.setup.get(me.schoolId);
  }

  @Put('session')
  session(@CurrentUser() me: AuthUser, @Body(new ZodPipe(SessionBody)) b: z.infer<typeof SessionBody>) {
    return this.setup.saveSession(me, b.startsOn, b.endsOn);
  }

  @Put('classes')
  classes(@CurrentUser() me: AuthUser, @Body(new ZodPipe(ClassesBody)) b: z.infer<typeof ClassesBody>) {
    return this.setup.saveClasses(me, b.counts);
  }

  @Put('fees')
  fees(@CurrentUser() me: AuthUser, @Body(new ZodPipe(FeesBody)) b: z.infer<typeof FeesBody>) {
    return this.setup.saveFees(me, b);
  }

  @Post('finish')
  @HttpCode(200)
  finish(@CurrentUser() me: AuthUser) {
    return this.setup.finish(me);
  }
}
