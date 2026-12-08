import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, Roles, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { AttendanceService } from './attendance.service';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date');
const DayQuery = z.object({ date: date.optional() });
const MonthQuery = z.object({ month: z.string().regex(/^\d{4}-\d{2}$/, 'Pick a month').optional() });
const SaveBody = z.object({
  date,
  version: z.string().max(40).nullable(),
  confirm: z.boolean().optional(),
  // Set when the phone saved it without internet: the moment the teacher pressed submit.
  takenAt: z.string().datetime({ offset: true }).optional(),
  marks: z
    .array(z.object({ enrollmentId: z.string().min(1).max(40), status: z.enum(['PRESENT', 'ABSENT', 'LATE', 'LEAVE']) }))
    .max(300, 'A class can have at most 300 students'),
});
const HolidayBody = z.object({ date, name: z.string().trim().min(2, 'Enter a name, e.g. Diwali').max(60) });

// Accountants do not see attendance (design: roles table). Teachers see only their own class.
@Controller('attendance')
export class AttendanceController {
  constructor(private att: AttendanceService) {}

  @Roles('ADMIN', 'TEACHER')
  @Get('day')
  day(@CurrentUser() me: AuthUser, @Query(new ZodPipe(DayQuery)) q: z.infer<typeof DayQuery>) {
    return this.att.overview(me, q.date);
  }

  @Roles('ADMIN')
  @Get('month')
  month(@CurrentUser() me: AuthUser, @Query(new ZodPipe(MonthQuery)) q: z.infer<typeof MonthQuery>) {
    return this.att.month(me, q.month);
  }

  @Roles('ADMIN', 'TEACHER')
  @Get('holidays')
  holidays(@CurrentUser() me: AuthUser) {
    return this.att.listHolidays(me);
  }

  @Roles('ADMIN')
  @Post('holidays')
  addHoliday(@CurrentUser() me: AuthUser, @Body(new ZodPipe(HolidayBody)) b: z.infer<typeof HolidayBody>) {
    return this.att.addHoliday(me, b);
  }

  @Roles('ADMIN')
  @Delete('holidays/:id')
  removeHoliday(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.att.removeHoliday(me, id);
  }

  @Roles('ADMIN', 'TEACHER')
  @Get('classes/:id')
  section(@CurrentUser() me: AuthUser, @Param('id') id: string, @Query(new ZodPipe(DayQuery)) q: z.infer<typeof DayQuery>) {
    return this.att.section(me, id, q.date);
  }

  @Roles('ADMIN', 'TEACHER')
  @Put('classes/:id')
  save(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body(new ZodPipe(SaveBody)) b: z.infer<typeof SaveBody>) {
    return this.att.save(me, id, b);
  }
}
