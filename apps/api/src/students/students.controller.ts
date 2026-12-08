import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, Roles, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { phone } from '../common/schemas';
import { StudentsService } from './students.service';

const ListQuery = z.object({
  q: z.string().max(100).optional(),
  classId: z.string().optional(),
  status: z.enum(['ACTIVE', 'LEFT']).default('ACTIVE'),
  rte: z.enum(['1', 'true']).optional().transform((v) => !!v),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(10).max(200).default(50),
});

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a date')
  .transform((s) => new Date(s + 'T00:00:00Z'))
  .refine((d) => d.getUTCFullYear() >= 1990 && d <= new Date(), 'This date looks wrong');
const text = (max: number) => z.string().trim().max(max).transform((s) => (s === '' ? null : s));

const StudentBody = z.object({
  name: z.string().trim().min(2, 'Enter the full name').max(120),
  admissionNo: z.string().trim().max(30).optional(),
  classSectionId: z.string().min(1, 'Pick a class'),
  dob: day.nullable().optional(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER']).nullable().optional(),
  guardianName: text(120).nullable().optional(),
  guardianPhone: phone.nullable().optional(),
  address: text(300).nullable().optional(),
  rte: z.boolean().optional(),
  transport: z.boolean().optional(),
});
const StudentPatch = StudentBody.partial().strict();

const Row = z.object({
  admissionNo: z.string().max(30).optional(),
  name: z.string().max(200).optional(),
  class: z.string().max(40).optional(),
  section: z.string().max(10).optional(),
  dob: z.string().max(40).optional(),
  gender: z.string().max(20).optional(),
  guardianName: z.string().max(200).optional(),
  guardianPhone: z.string().max(40).optional(),
  address: z.string().max(500).optional(),
  rte: z.string().max(10).optional(),
  transport: z.string().max(10).optional(),
});
const ImportBody = z.object({
  fileName: z.string().max(200).default('students.xlsx'),
  rows: z.array(Row).min(1, 'The file has no rows').max(5000, 'Import at most 5,000 rows at a time'),
});

@Controller('students')
export class StudentsController {
  constructor(private students: StudentsService) {}

  @Roles('ADMIN', 'ACCOUNTANT')
  @Get()
  list(@CurrentUser() me: AuthUser, @Query(new ZodPipe(ListQuery)) q: z.infer<typeof ListQuery>) {
    return this.students.list(me.schoolId, q);
  }

  @Roles('ADMIN', 'ACCOUNTANT')
  @Get('stats')
  stats(@CurrentUser() me: AuthUser) {
    return this.students.stats(me.schoolId);
  }

  @Roles('ADMIN')
  @Get('imports')
  imports(@CurrentUser() me: AuthUser) {
    return this.students.imports(me.schoolId);
  }

  @Roles('ADMIN')
  @Post('import/check')
  @HttpCode(200)
  importCheck(@CurrentUser() me: AuthUser, @Body(new ZodPipe(ImportBody)) b: z.infer<typeof ImportBody>) {
    return this.students.importCheck(me.schoolId, b.rows);
  }

  @Roles('ADMIN')
  @Post('import')
  importCommit(@CurrentUser() me: AuthUser, @Body(new ZodPipe(ImportBody)) b: z.infer<typeof ImportBody>) {
    return this.students.importCommit(me, b.fileName, b.rows);
  }

  @Roles('ADMIN')
  @Post('imports/:id/undo')
  @HttpCode(200)
  undo(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.students.undoImport(me, id);
  }

  @Roles('ADMIN', 'ACCOUNTANT')
  @Get(':id')
  get(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.students.get(me, id);
  }

  @Roles('ADMIN')
  @Post()
  create(@CurrentUser() me: AuthUser, @Body(new ZodPipe(StudentBody)) b: z.infer<typeof StudentBody>) {
    return this.students.create(me, b);
  }

  @Roles('ADMIN')
  @Patch(':id')
  update(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body(new ZodPipe(StudentPatch)) b: z.infer<typeof StudentPatch>) {
    return this.students.update(me, id, b);
  }
}
