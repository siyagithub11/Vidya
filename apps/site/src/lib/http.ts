import 'server-only';
import { NextResponse } from 'next/server';
import { SiteError } from '@vidya/db/site-server';

/** Visitor's IP (behind Vercel / nginx the first address in x-forwarded-for). */
export const clientIp = (req: Request) => req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || '?';

/** Shared website errors → JSON in the same shape as the Vidya API ({ message }). */
export function fail(e: unknown) {
  if (e instanceof SiteError) return NextResponse.json({ statusCode: e.status, message: e.message }, { status: e.status });
  console.error('website api', e);
  return NextResponse.json({ statusCode: 500, message: 'Something went wrong. Please try again.' }, { status: 500 });
}
