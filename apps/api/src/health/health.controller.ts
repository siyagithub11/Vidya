import { Controller, Get, Query, ServiceUnavailableException } from '@nestjs/common';
import { Public } from '../common/decorators';
import { PrismaService, firstLine } from '../prisma/prisma.service';

@Controller('health')
export class HealthController {
  constructor(private prisma: PrismaService) {}

  /**
   * /api/health          -> is the database reachable?
   * /api/health?deep=1   -> also reads the login tables, to find a missing column or table.
   * Shows error text only, never data or passwords.
   */
  @Public()
  @Get()
  async check(@Query('deep') deep?: string) {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch (e) {
      throw new ServiceUnavailableException({ ok: false, db: 'down', error: firstLine(e) });
    }
    if (!deep) return { ok: true, db: 'up' };

    const probe = async (name: string, run: () => Promise<unknown>) => {
      try {
        await run();
        return { name, ok: true };
      } catch (e) {
        const meta = (e as { meta?: unknown; code?: string });
        return { name, ok: false, code: meta.code, meta: meta.meta, error: lastLine(e) };
      }
    };
    const none = '0000000000';
    const checks = [
      await probe('users', () => this.prisma.user.findFirst({ where: { phone: none, active: true } })),
      await probe('parent_accounts', () => this.prisma.parentAccount.findFirst({ where: { phone: none, active: true } })),
      await probe('schools', () => this.prisma.school.findFirst()),
      await probe('audit_logs', () => this.prisma.auditLog.findFirst()),
      await probe('migrations', async () => {
        const rows = await this.prisma.$queryRaw<{ migration_name: string }[]>`SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY migration_name`;
        if (rows.length === 0) throw new Error('no migrations recorded');
        return rows;
      }),
    ];
    const columns = await this.prisma.$queryRaw<{ table_name: string; column_name: string }[]>`
      SELECT table_name::text AS table_name, column_name::text AS column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name IN ('users', 'parent_accounts') ORDER BY 1, 2`.catch(() => []);
    return {
      ok: checks.every((c) => c.ok),
      db: 'up',
      checks,
      columns: columns.reduce<Record<string, string[]>>((a, r) => ((a[r.table_name] ??= []).push(r.column_name), a), {}),
    };
  }
}

/** Prisma puts the reason on the last line of its message. Keep that line only, with any password hidden. */
function lastLine(e: unknown) {
  const lines = String((e as Error)?.message ?? e)
    .replace(/(postgres(?:ql)?:\/\/[^:\s]+:)[^@\s]+@/g, '$1***@')
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);
  return (lines[lines.length - 1] ?? '').slice(0, 300);
}