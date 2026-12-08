import { Body, Controller, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, Roles, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { NewYearService } from './new-year.service';

const PlanBody = z.object({ rows: z.array(z.object({ studentId: z.string().min(1).max(40), to: z.string().min(1).max(40).nullable() })).max(300) });

// Owner and office only.
@Roles('ADMIN')
@Controller('new-year')
export class NewYearController {
  constructor(private ny: NewYearService) {}

  @Get() overview(@CurrentUser() me: AuthUser) { return this.ny.overview(me); }
  @Post('prepare') @HttpCode(200) prepare(@CurrentUser() me: AuthUser) { return this.ny.prepare(me); }
  @Get('classes/:id') plan(@CurrentUser() me: AuthUser, @Param('id') id: string) { return this.ny.classPlan(me, id); }
  @Put('classes/:id') save(@CurrentUser() me: AuthUser, @Param('id') id: string, @Body(new ZodPipe(PlanBody)) b: z.infer<typeof PlanBody>) { return this.ny.savePlan(me, id, b.rows); }
  @Post('start') @HttpCode(200) start(@CurrentUser() me: AuthUser) { return this.ny.start(me); }
}
