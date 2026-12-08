import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { GRADES } from '@vidya/db';
import { CurrentUser, Roles, type AuthUser } from '../common/decorators';
import { phone } from '../common/schemas';
import { ZodPipe } from '../common/zod.pipe';
import { AdmissionsService } from './admissions.service';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date').transform((s) => new Date(s + 'T00:00:00Z'));
const dob = date.refine((d) => d.getUTCFullYear() >= 1990 && d <= new Date(), 'This date looks wrong');
const text = (max: number) => z.string().trim().max(max).transform((s) => (s === '' ? null : s));
const Docs = z.object({ birth: z.boolean(), address: z.boolean(), photo: z.boolean(), aadhaar: z.boolean() }).partial();

const Fields = z.object({
  childName: z.string().trim().min(2, 'Write the child’s full name').max(100),
  dob: dob.nullable().optional(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']).nullable().optional(),
  grade: z.enum(GRADES, 'Pick the class'),
  rte: z.boolean().optional(),
  transport: z.boolean().optional(),
  guardianName: text(100).nullable().optional(),
  motherName: text(100).nullable().optional(),
  phone,
  address: text(300).nullable().optional(),
  previousSchool: text(150).nullable().optional(),
  source: z.enum(['Walk-in', 'Phone call', 'Referral', 'Website', 'Other']).nullable().optional(),
  notes: text(1000).nullable().optional(),
  visitOn: date.nullable().optional(),
  documents: Docs.optional(),
});
const Admit = z.object({
  classSectionId: z.string().min(1, 'Pick the section'),
  admissionNo: z.string().trim().max(20).optional().transform((s) => s || undefined),
});
const CreateBody = Fields.extend({ status: z.enum(['ENQUIRY', 'VISIT', 'FORM']).optional(), admit: Admit.optional() });
const PatchBody = Fields.partial()
  .extend({ status: z.enum(['ENQUIRY', 'VISIT', 'FORM', 'NOT_JOINING']).optional(), closedReason: text(300).nullable().optional(), touched: z.boolean().optional() })
  .strict();
const PreviewQuery = z.object({
  grade: z.enum(GRADES),
  rte: z.enum(['0', '1']).default('0').transform((v) => v === '1'),
  transport: z.enum(['0', '1']).default('0').transform((v) => v === '1'),
  phone: phone.optional(),
});

@Controller('admissions')
export class AdmissionsController {
  constructor(private svc: AdmissionsService) {}

  @Roles('ADMIN', 'ACCOUNTANT')
  @Get()
  board(@CurrentUser() me: AuthUser, @Query('q') q?: string, @Query('grade') grade?: string) {
    return this.svc.board(me.schoolId, { q: q?.slice(0, 100), grade: grade && (GRADES as readonly string[]).includes(grade) ? grade : undefined });
  }

  @Roles('ADMIN', 'ACCOUNTANT')
  @Get('family')
  family(@CurrentUser() me: AuthUser, @Query(new ZodPipe(z.object({ phone }))) q: { phone: string }) {
    return this.svc.family(me.schoolId, q.phone);
  }

  @Roles('ADMIN', 'ACCOUNTANT')
  @Get('preview')
  preview(@CurrentUser() me: AuthUser, @Query(new ZodPipe(PreviewQuery)) q: z.infer<typeof PreviewQuery>) {
    return this.svc.preview(me.schoolId, q);
  }

  @Roles('ADMIN', 'ACCOUNTANT')
  @Get(':id')
  get(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.svc.get(me.schoolId, id);
  }

  @Roles('ADMIN')
  @Post()
  create(@CurrentUser() me: AuthUser, @Body(new ZodPipe(CreateBody)) b: z.infer<typeof CreateBody>) {
    const { admit, ...d } = b;
    return this.svc.create(me, d, admit);
  }

  @Roles('ADMIN')
  @Patch(':id')
  update(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body(new ZodPipe(PatchBody)) b: z.infer<typeof PatchBody>) {
    return this.svc.update(me, id, b);
  }

  @Roles('ADMIN')
  @Post(':id/admit')
  @HttpCode(200)
  admit(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body(new ZodPipe(Admit)) b: z.infer<typeof Admit>) {
    return this.svc.admit(me, id, b);
  }
}
