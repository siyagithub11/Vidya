import { NextResponse } from 'next/server';
import { createEnquiry, EnquirySchema, fieldErrors } from '@vidya/db/site-server';
import { db } from '@/lib/db';
import { clientIp, fail } from '@/lib/http';

/** Admission enquiry from the website → Admissions board in Vidya (source "Website"). */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const r = EnquirySchema.safeParse(body);
  if (!r.success) return NextResponse.json(fieldErrors(r.error), { status: 400 });
  try {
    return NextResponse.json(await createEnquiry(db, clientIp(req), r.data));
  } catch (e) {
    return fail(e);
  }
}
