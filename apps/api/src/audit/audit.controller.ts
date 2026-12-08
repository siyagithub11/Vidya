import { Controller, Get, Query } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser, Roles, type AuthUser } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { AuditService } from './audit.service';

const ListQuery = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  entity: z.string().optional(),
  actorId: z.string().optional(),
});

@Controller('audit')
export class AuditController {
  constructor(private audit: AuditService) {}

  @Roles('ADMIN')
  @Get()
  list(@CurrentUser() me: AuthUser, @Query(new ZodPipe(ListQuery)) q: z.infer<typeof ListQuery>) {
    return this.audit.list(me.schoolId, q);
  }
}
