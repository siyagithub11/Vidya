import { NextResponse } from 'next/server';
import { siteSchool } from '@vidya/db/site-server';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

/**
 * Setup check for whoever puts the website online: says in plain words why the website cannot read
 * the school. Shows no password, user name or host, only what is wrong.
 */
export async function GET() {
  const url = process.env.DATABASE_URL ?? '';
  const out = (ok: boolean, problem: string, fix: string) =>
    NextResponse.json({ ok, problem, fix }, { status: ok ? 200 : 503, headers: { 'Cache-Control': 'no-store' } });

  if (!url) return out(false, 'DATABASE_URL is not set.', 'Add DATABASE_URL in the hosting settings, then redeploy.');
  if (!/^postgres(ql)?:\/\//.test(url)) {
    const first = url.trimStart()[0];
    const hint = first === '"' || first === "'" ? ' It starts with a quote mark: remove the quotes.' : url !== url.trimStart() ? ' It starts with a space: remove it.' : /^\w+=/.test(url) ? ' It starts with "NAME=": paste only the part after =.' : /^psql\s/.test(url) ? ' It starts with "psql": paste only the postgresql://… part.' : '';
    return out(false, 'DATABASE_URL does not start with postgresql://.' + hint, 'Fix the value, save, then redeploy.');
  }
  if (url !== url.trim()) return out(false, 'DATABASE_URL ends with a space or new line.', 'Remove it, save, then redeploy.');
  try {
    const s = await siteSchool(db);
    if (!s) return out(false, 'The database has no school yet.', 'Finish the setup wizard in the Vidya staff app.');
    return out(true, '', '');
  } catch (e) {
    const m = String((e as Error)?.message ?? e);
    const code = (e as { errorCode?: string })?.errorCode;
    if (code === 'P1000' || /authentication failed|password/i.test(m)) return out(false, 'The database refused the user name or password.', 'Check the user name (vidya_site) and the password in DATABASE_URL, or set a new password in Neon; then redeploy.');
    if (code === 'P1001' || /can't reach|ENOTFOUND|timed out/i.test(m)) return out(false, 'The database server cannot be reached.', 'Check the host part of DATABASE_URL (it ends in .neon.tech) and that the Neon project is running.');
    if (code === 'P1003' || /does not exist/i.test(m)) return out(false, 'The database name or a table does not exist.', 'Check the database name at the end of DATABASE_URL (e.g. /neondb), and run pnpm db:deploy on your computer.');
    if (/permission denied/i.test(m)) return out(false, 'The website login is not allowed to read a table.', 'Run deploy/website-db-role.sql again in the Neon SQL Editor.');
    if (/query engine|libquery|could not locate/i.test(m)) return out(false, 'The database library is missing from the build.', 'Redeploy; if it stays, send the Vercel logs.');
    return out(false, 'Unknown database error (code ' + (code ?? 'none') + ').', 'Look at the hosting logs for "website: could not read the school".');
  }
}