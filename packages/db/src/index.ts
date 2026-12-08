export * from '@prisma/client';
import { PrismaClient } from '@prisma/client';

/** Format paise as Indian rupees: 34480000 → "₹3,44,800" */
export function formatPaise(paise: number): string {
  const rupees = paise / 100;
  return '₹' + rupees.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

/** Rupees (as typed by a person) → paise. Throws on bad input instead of guessing. */
export function rupeesToPaise(rupees: number | string): number {
  const n = typeof rupees === 'string' ? Number(rupees.replace(/[₹,\s]/g, '')) : rupees;
  if (!Number.isFinite(n) || n < 0) throw new Error('Invalid amount: ' + rupees);
  return Math.round(n * 100);
}

export function createPrisma() {
  return new PrismaClient();
}

export * from './school';
export * from './money';
export * from './site';
