import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { Prisma } from '@vidya/db';

type Db = Pick<Prisma.TransactionClient, 'academicSession'>;

/** The current academic session. Throws a clear message if setup has not created one. */
export async function currentSession(db: Db, schoolId: string) {
  const s = await db.academicSession.findFirst({ where: { schoolId, isCurrent: true } });
  if (!s) throw new BadRequestException('No academic session yet. Finish step 2 of the setup wizard first.');
  return s;
}

/** Closed sessions are read-only. Call before any write that belongs to a session. */
export function assertOpen(session: { status: string; name: string }) {
  if (session.status === 'CLOSED') throw new ForbiddenException(`Session ${session.name} is closed. Nothing in it can be changed.`);
}
