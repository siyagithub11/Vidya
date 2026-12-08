import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@vidya/db';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Database');

  constructor() {
    // Connect through node-postgres: Node tries IPv4 and IPv6 side by side, so a host that
    // cannot use IPv6 (e.g. Render) still reaches Neon. Same database, same queries.
    super({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
  }

  /**
   * Connect at start, but do not stop the API if the database is slow to answer
   * (e.g. Neon waking up on a free plan). Prisma connects again on the first query.
   */
  async onModuleInit() {
    for (let attempt = 1; attempt <= 6; attempt++) {
      try {
        await this.$connect();
        if (attempt > 1) this.log.log(`Connected on attempt ${attempt}.`);
        return;
      } catch (e) {
        this.log.warn(`Could not reach the database (attempt ${attempt} of 6): ${firstLine(e)}`);
        if (attempt < 6) await new Promise((r) => setTimeout(r, 5000));
      }
    }
    this.log.error('Starting without a database connection. Check DATABASE_URL; /api/health shows the error.');
  }
  async onModuleDestroy() {
    await this.$disconnect();
  }
}

/** The useful line of a Prisma error, without a password (Prisma never prints it, but be safe). */
export function firstLine(e: unknown) {
  const m = String((e as Error)?.message ?? e).replace(/(postgres(?:ql)?:\/\/[^:\s]+:)[^@\s]+@/g, '$1***@');
  const lines = m.split('\n').map((x) => x.trim()).filter(Boolean);
  const code = (e as { errorCode?: string })?.errorCode;
  return `${code ? code + ': ' : ''}${lines.find((l) => !/^Invalid `|invocation:$/.test(l)) ?? lines[0] ?? ''}`.slice(0, 300);
}