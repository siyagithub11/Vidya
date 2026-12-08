// Server code for the public school website, shared by the website app (apps/site)
// and the API (apps/api), so both follow the same rules. Never import this in browser code.
import { z } from 'zod';
import type { Prisma, PrismaClient } from '@prisma/client';
import { GRADES, gradeLabel } from './school';
import { siteContent } from './site';

const DAY = 86_400_000;
const gradeIdx = (g: string) => GRADES.indexOf(g as (typeof GRADES)[number]);

/** A mistake the visitor can fix or a limit they hit. `status` is the HTTP status to answer with. */
export class SiteError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** Indian mobile number: 10 digits starting 6–9. Accepts "+91 98100 00001" and cleans it. */
const phone = z
  .string()
  .transform((s) => s.replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, ''))
  .pipe(z.string().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit mobile number'));

export const EnquirySchema = z.object({
  childName: z.string().trim().min(2, 'Write the child’s name').max(100),
  grade: z.enum(GRADES, 'Pick the class'),
  guardianName: z.string().trim().min(2, 'Write your name').max(100),
  phone,
  message: z.string().trim().max(500).optional(),
  website: z.string().max(0, 'Please leave this empty').optional(), // hidden field: only bots fill it
});
export type Enquiry = z.infer<typeof EnquirySchema>;

export const TcQuerySchema = z.object({
  no: z.string().trim().min(3, 'Enter the TC number').max(40),
  name: z.string().trim().min(2, 'Enter the student’s first name').max(60),
});

/** Same answer shape as the API's validation errors: { message, fields: [{ field, message }] }. */
export function fieldErrors(e: z.ZodError) {
  return { message: 'Please check the highlighted fields', fields: e.issues.map((i) => ({ field: i.path.join('.'), message: i.message })) };
}

/** Small in-memory limit per key (IP). Best effort: each server process keeps its own count. */
const hits = new Map<string, number[]>();
export function tooMany(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= max) { hits.set(key, list); return true; }
  list.push(now); hits.set(key, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
  return false;
}

/** The school this website is for: SITE_SCHOOL_ID, else the first school made (one website per install). */
export async function siteSchool(db: PrismaClient) {
  const id = process.env.SITE_SCHOOL_ID;
  const select = { id: true, name: true, board: true, udise: true, city: true, state: true, phone: true, email: true, address: true, pincode: true, website: true, createdAt: true } as const;
  return id ? db.school.findUnique({ where: { id }, select }) : db.school.findFirst({ orderBy: { createdAt: 'asc' }, select });
}

export type PublicSite = NonNullable<Awaited<ReturnType<typeof getPublicSite>>>;

const currentSession = (db: PrismaClient, schoolId: string) =>
  db.academicSession.findFirst({ where: { schoolId, isCurrent: true }, select: { id: true, name: true, status: true } });

/** Everything the public pages show. null = no school yet. */
export async function getPublicSite(db: PrismaClient) {
  const s = await siteSchool(db);
  if (!s) return null;
  const session = await currentSession(db, s.id);
  const c = siteContent(s.website, s, session?.name);
  const classes = session ? await db.classSection.findMany({ where: { sessionId: session.id }, distinct: ['grade'], select: { grade: true } }) : [];
  const grades = classes.map((x) => x.grade).sort((a, b) => gradeIdx(a) - gradeIdx(b));
  let fees: { grade: string; label: string; items: { name: string; frequency: string; amountPaise: number }[] }[] = [];
  if (c.admissions.showFees && session) {
    const rules = await db.feeRule.findMany({ where: { sessionId: session.id, amountPaise: { gt: 0 }, feeHead: { active: true } }, include: { feeHead: { select: { name: true, frequency: true, transportOnly: true, sortOrder: true } } } });
    const by = new Map<string, (typeof fees)[number]['items']>();
    for (const r of rules.sort((a, b) => a.feeHead.sortOrder - b.feeHead.sortOrder)) {
      const list = by.get(r.grade) ?? [];
      list.push({ name: r.feeHead.name + (r.feeHead.transportOnly ? ' (bus)' : ''), frequency: r.feeHead.frequency, amountPaise: r.amountPaise });
      by.set(r.grade, list);
    }
    fees = [...by.entries()].sort((a, b) => gradeIdx(a[0]) - gradeIdx(b[0])).map(([grade, items]) => ({ grade, label: gradeLabel(grade), items }));
  }
  // No numbers written by the school yet: show only facts Vidya knows.
  if (!c.stats.length) {
    const range = grades.length ? (grades.length > 1 ? `${gradeLabel(grades[0])} – ${gradeLabel(grades[grades.length - 1]).replace('Class ', '')}` : gradeLabel(grades[0])) : '';
    c.stats = [
      ...(range ? [{ value: range, label: 'Classes' }] : []),
      ...(s.board ? [{ value: s.board, label: 'Board' }] : []),
      ...(c.established ? [{ value: c.established, label: 'Since' }] : []),
      ...(c.admissions.open && c.admissions.session ? [{ value: c.admissions.session, label: 'Admissions open' }] : []),
    ];
  }
  return {
    school: { name: s.name, city: s.city, state: s.state, board: s.board, udise: s.udise },
    content: c,
    grades: grades.map((g) => ({ grade: g, label: gradeLabel(g) })),
    enquiryOpen: !!session && session.status === 'OPEN',
    fees,
  };
}

/** A website photo (only of the website's school). */
export async function getSiteImage(db: PrismaClient, id: string) {
  const s = await siteSchool(db);
  if (!s || !/^[a-z0-9]{10,40}$/i.test(id)) return null;
  return db.siteImage.findFirst({ where: { id, schoolId: s.id }, select: { mime: true, data: true } });
}

/** Website enquiry → a new enquiry on the Admissions board (source "Website"). */
export async function createEnquiry(db: PrismaClient, ip: string, d: Enquiry) {
  if (tooMany('ip:' + ip, 5, 60 * 60_000)) throw new SiteError(429, 'Too many enquiries from here. Please call the school instead.');
  const s = await siteSchool(db);
  const session = s && (await currentSession(db, s.id));
  // The office sees it on the Admissions board. Made "by" the owner, since nobody on staff typed it.
  const owner = s && (await db.user.findFirst({ where: { schoolId: s.id, role: 'OWNER' }, orderBy: { createdAt: 'asc' }, select: { id: true } }));
  if (!s || !session || session.status !== 'OPEN' || !owner) throw new SiteError(503, 'Enquiries are closed right now. Please call the school.');
  const since = new Date(Date.now() - DAY);
  // Same parent phone and class in the last day: do not make it twice.
  const dup = await db.admission.findFirst({ where: { schoolId: s.id, sessionId: session.id, phone: d.phone, grade: d.grade, createdAt: { gte: since } }, select: { id: true } });
  if (dup) return { ok: true };
  // Kept in the database, so the limit holds even with many server copies.
  const today = await db.admission.count({ where: { schoolId: s.id, phone: d.phone, source: 'Website', createdAt: { gte: since } } });
  if (today >= 3) throw new SiteError(429, 'Too many enquiries from here. Please call the school instead.');
  await db.$transaction(async (tx) => {
    const a = await tx.admission.create({
      select: { id: true, childName: true, grade: true, phone: true },
      data: {
        schoolId: s.id, sessionId: session.id, createdById: owner.id, childName: d.childName, grade: d.grade,
        guardianName: d.guardianName, phone: d.phone, source: 'Website', notes: d.message || null, status: 'ENQUIRY', documents: {} as Prisma.InputJsonValue,
      },
    });
    await tx.auditLog.create({ select: { id: true }, data: { schoolId: s.id, actorId: null, action: 'admission.website', entity: 'Admission', entityId: a.id, summary: `Website enquiry for ${a.childName} (${gradeLabel(a.grade)}), parent ${a.phone}`, ip } });
  });
  return { ok: true };
}

/** Another school checks a TC: number + the child's first name must match. Shows little. */
export async function verifyTc(db: PrismaClient, ip: string, no: string, name: string) {
  if (tooMany('tc:' + ip, 20, 60 * 60_000)) throw new SiteError(429, 'Too many checks. Please try again later.');
  const s = await siteSchool(db);
  if (!s) return { valid: false as const };
  const st = await db.student.findFirst({
    where: { schoolId: s.id, tcNo: { equals: no.trim(), mode: 'insensitive' } },
    select: { name: true, tcIssuedOn: true, enrollments: { orderBy: { session: { startsOn: 'desc' } }, take: 1, select: { classSection: { select: { grade: true } }, session: { select: { name: true } } } } },
  });
  const first = (x: string) => x.trim().split(/\s+/)[0].toLowerCase();
  if (!st || first(st.name) !== first(name)) return { valid: false as const };
  const e = st.enrollments[0];
  const masked = st.name.split(/\s+/).map((w, i) => (i === 0 ? w : w[0] + '.')).join(' ');
  return { valid: true as const, name: masked, cls: e ? gradeLabel(e.classSection.grade) : null, session: e?.session.name ?? null, issuedOn: st.tcIssuedOn?.toISOString().slice(0, 10) ?? null, school: s.name };
}
