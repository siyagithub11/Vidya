import 'server-only';
import { PrismaClient } from '@vidya/db';

// One Prisma client per server process (dev reloads reuse it).
const g = globalThis as unknown as { vidyaSiteDb?: PrismaClient };
export const db = g.vidyaSiteDb ?? new PrismaClient();
if (process.env.NODE_ENV !== 'production') g.vidyaSiteDb = db;
