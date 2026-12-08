import { Injectable } from '@nestjs/common';
import type { Prisma } from '@vidya/db';
import { PrismaService } from '../prisma/prisma.service';

export interface AuditEntry {
  schoolId: string;
  actorId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  summary: string;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
  ip?: string;
}

type Tx = Prisma.TransactionClient;

@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}

  /**
   * Write an audit row. Pass `tx` when inside a transaction so the audit row
   * is saved together with the change (both or neither).
   */
  log(entry: AuditEntry, tx?: Tx) {
    return (tx ?? this.prisma).auditLog.create({ data: entry });
  }

  async list(schoolId: string, opts: { cursor?: string; limit: number; entity?: string; actorId?: string }) {
    const rows = await this.prisma.auditLog.findMany({
      where: { schoolId, entity: opts.entity, actorId: opts.actorId },
      orderBy: [{ at: 'desc' }, { id: 'desc' }],
      take: opts.limit + 1,
      ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
      select: {
        id: true,
        action: true,
        entity: true,
        entityId: true,
        summary: true,
        ip: true,
        at: true,
        actor: { select: { id: true, name: true, role: true } },
      },
    });
    const hasMore = rows.length > opts.limit;
    const items = hasMore ? rows.slice(0, opts.limit) : rows;
    return { items, nextCursor: hasMore ? items[items.length - 1].id : null };
  }
}
