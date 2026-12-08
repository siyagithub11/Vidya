import { NextResponse } from 'next/server';
import { fieldErrors, TcQuerySchema, verifyTc } from '@vidya/db/site-server';
import { db } from '@/lib/db';
import { clientIp, fail } from '@/lib/http';

/** Another school checks a TC number + first name. */
export async function GET(req: Request) {
  const q = Object.fromEntries(new URL(req.url).searchParams);
  const r = TcQuerySchema.safeParse(q);
  if (!r.success) return NextResponse.json(fieldErrors(r.error), { status: 400 });
  try {
    return NextResponse.json(await verifyTc(db, clientIp(req), r.data.no, r.data.name), { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    return fail(e);
  }
}
