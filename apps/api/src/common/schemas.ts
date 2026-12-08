import { z } from 'zod';

/** Indian mobile number: 10 digits starting 6–9. Accepts "+91 98100 00001" and cleans it. */
export const phone = z
  .string()
  .transform((s) => s.replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, ''))
  .pipe(z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number'));

export const password = z.string().min(8, 'Use at least 8 characters').max(72);
