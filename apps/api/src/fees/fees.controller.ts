import { Body, Controller, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { GRADES } from '@vidya/db';
import { CurrentUser, Roles, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { indiaToday } from './billing';
import { FeesService } from './fees.service';
import { PaymentsService } from './payments.service';

const paise = z.number().int('Amount must be in whole paise').min(0, 'Cannot be negative').max(1_00_00_000_00, 'Too large');
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use a month like 2026-12');
const Freq = z.enum(['MONTHLY', 'QUARTERLY', 'ANNUAL', 'ONE_TIME']);
const HeadBody = z.object({
  name: z.string().trim().min(2, 'Give the fee a name').max(60),
  frequency: Freq,
  transportOnly: z.boolean().default(false),
  isTuition: z.boolean().default(false),
});
const HeadPatch = HeadBody.partial().extend({ active: z.boolean().optional() }).strict();
const AmountsBody = z.object({ amounts: z.partialRecord(z.enum(GRADES), paise) });
const SettingsBody = z.object({
  dueDay: z.number().int().min(1).max(28, 'Pick a day from 1 to 28'),
  lateFinePerWeekPaise: paise,
  lateFineMaxPaise: paise,
  siblingDiscountPct: z.number().int().min(0).max(100),
});
const CollectBody = z.object({
  studentId: z.string().min(1),
  amountPaise: z.number().int().min(100, 'Enter the amount received'),
  mode: z.enum(['CASH', 'UPI', 'CHEQUE', 'CARD', 'BANK_TRANSFER']),
  reference: z.string().trim().max(60).optional(),
  idempotencyKey: z.string().min(8).max(80),
  waiveFine: z.boolean().default(false),
});
const VoidBody = z.object({ reason: z.string().trim().min(5, 'Write why this receipt is cancelled').max(300) });
const OutstandingQuery = z.object({
  classId: z.string().optional(),
  overdue: z.enum(['1', 'true']).optional().transform((v) => !!v),
  q: z.string().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(10).max(500).default(50),
});

@Controller('fees')
export class FeesController {
  constructor(private fees: FeesService, private payments: PaymentsService) {}

  // Structure
  @Roles('ADMIN', 'ACCOUNTANT')
  @Get('structure')
  structure(@CurrentUser() me: AuthUser) {
    return this.fees.structure(me.schoolId);
  }

  @Roles('ADMIN')
  @Post('heads')
  addHead(@CurrentUser() me: AuthUser, @Body(new ZodPipe(HeadBody)) b: z.infer<typeof HeadBody>) {
    return this.fees.addHead(me, b);
  }

  @Roles('ADMIN')
  @Patch('heads/:id')
  updateHead(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body(new ZodPipe(HeadPatch)) b: z.infer<typeof HeadPatch>) {
    return this.fees.updateHead(me, id, b);
  }

  @Roles('ADMIN')
  @Put('heads/:id/amounts')
  amounts(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body(new ZodPipe(AmountsBody)) b: z.infer<typeof AmountsBody>) {
    return this.fees.setAmounts(me, id, b.amounts as Record<string, number>);
  }

  @Roles('ADMIN')
  @Put('settings')
  settings(@CurrentUser() me: AuthUser, @Body(new ZodPipe(SettingsBody)) b: z.infer<typeof SettingsBody>) {
    return this.fees.saveSettings(me, b);
  }

  // Bills
  @Roles('ADMIN', 'ACCOUNTANT')
  @Post('bills/generate')
  @HttpCode(200)
  async generate(@CurrentUser() me: AuthUser, @Body(new ZodPipe(z.object({ upTo: month.optional() }))) b: { upTo?: string }) {
    if (b.upTo) await this.fees.assertMonthInSession(me.schoolId, b.upTo);
    return this.fees.generate(me, b.upTo);
  }

  // Desk
  @Roles('ADMIN', 'ACCOUNTANT')
  @Get('summary')
  summary(@CurrentUser() me: AuthUser) {
    return this.payments.summary(me.schoolId);
  }

  @Roles('ADMIN', 'ACCOUNTANT')
  @Get('outstanding')
  outstanding(@CurrentUser() me: AuthUser, @Query(new ZodPipe(OutstandingQuery)) q: z.infer<typeof OutstandingQuery>) {
    return this.payments.outstanding(me.schoolId, { ...q, overdueOnly: q.overdue });
  }

  @Roles('ADMIN', 'ACCOUNTANT')
  @Get('students/:id/dues')
  dues(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.payments.dues(me.schoolId, id);
  }

  @Roles('ADMIN', 'ACCOUNTANT')
  @Post('payments')
  collect(@CurrentUser() me: AuthUser, @Body(new ZodPipe(CollectBody)) b: z.infer<typeof CollectBody>) {
    return this.payments.collect(me, b);
  }

  @Roles('ADMIN', 'ACCOUNTANT')
  @Get('payments')
  dayBook(@CurrentUser() me: AuthUser, @Query('day') day?: string) {
    const d = day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : indiaToday().toISOString().slice(0, 10);
    return this.payments.dayBook(me.schoolId, d);
  }

  @Roles('ADMIN', 'ACCOUNTANT')
  @Get('payments/:id')
  receipt(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.payments.receipt(me.schoolId, id);
  }

  // Only the owner can cancel a receipt: the person who took the money cannot undo it alone.
  @Roles('OWNER')
  @Post('payments/:id/void')
  @HttpCode(200)
  void(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body(new ZodPipe(VoidBody)) b: z.infer<typeof VoidBody>) {
    return this.payments.void(me, id, b.reason);
  }
}
