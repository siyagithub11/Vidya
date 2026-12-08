import { Controller, Get, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, Roles, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { ReportsService } from './reports.service';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date');
const Range = z.object({ from: date, to: date });
const Register = z.object({ classId: z.string().min(1, 'Pick a class').max(40), month: z.string().regex(/^\d{4}-\d{2}$/, 'Pick a month') });
const ClassQ = z.object({ classId: z.string().max(40).optional() });

// Roles follow the design's permissions table: reports for owner and office, fee reports also for the accountant.
@Controller('reports')
export class ReportsController {
  constructor(private reports: ReportsService) {}

  @Roles('ADMIN') @Get('strength')
  strength(@CurrentUser() me: AuthUser) { return this.reports.strength(me); }

  @Roles('ADMIN') @Get('students')
  students(@CurrentUser() me: AuthUser, @Query(new ZodPipe(ClassQ)) q: z.infer<typeof ClassQ>) { return this.reports.students(me, q.classId || undefined); }

  @Roles('ADMIN', 'ACCOUNTANT') @Get('collection')
  collection(@CurrentUser() me: AuthUser, @Query(new ZodPipe(Range)) q: z.infer<typeof Range>) { return this.reports.collection(me, q.from, q.to); }

  @Roles('ADMIN') @Get('register')
  register(@CurrentUser() me: AuthUser, @Query(new ZodPipe(Register)) q: z.infer<typeof Register>) { return this.reports.register(me, q.classId, q.month); }

  @Roles('ADMIN') @Get('data-check')
  dataCheck(@CurrentUser() me: AuthUser) { return this.reports.dataCheck(me); }

  @Roles('ADMIN') @Get('left')
  left(@CurrentUser() me: AuthUser) { return this.reports.left(me); }

  @Roles('ADMIN') @Get('admissions')
  admissions(@CurrentUser() me: AuthUser) { return this.reports.admissions(me); }
}
