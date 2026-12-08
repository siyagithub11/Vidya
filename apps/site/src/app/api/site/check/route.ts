import { NextResponse } from 'next/server';
import { siteSchool } from '@vidya/db/site-server';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

/**
 * Setup check for whoever puts the website online: says why the website cannot read the school,
 * and shows the database address the server really got. Never shows the password (only its length).
 */
export async function GET() {
  const raw = process.env.DATABASE_URL ?? '';
  const seen = describe(raw);
  const deploy = { env: process.env.VERCEL_ENV ?? null, commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null, region: process.env.VERCEL_REGION ?? null };
  const out = (ok: boolean, problem: string, fix: string, error?: string) =>
    NextResponse.json({ ok, problem, fix, error, databaseUrlSeen: seen, deploy }, { status: ok ? 200 : 503, headers: { 'Cache-Control': 'no-store' } });

  if (!raw) return out(false, 'DATABASE_URL is not set.', 'Add DATABASE_URL in the hosting settings (Production), then redeploy.');
  if (!/^postgres(ql)?:\/\//.test(raw)) {
    const first = raw.trimStart()[0];
    const hint = first === '"' || first === "'" ? ' It starts with a quote mark: remove the quotes.' : raw !== raw.trimStart() ? ' It starts with a space: remove it.' : /^\w+=/.test(raw) ? ' It starts with "NAME=": paste only the part after =.' : /^psql\s/.test(raw) ? ' It starts with "psql": paste only the postgresql://… part.' : '';
    return out(false, 'DATABASE_URL does not start with postgresql://.' + hint, 'Fix the value, save, then redeploy.');
  }
  if (raw !== raw.trim()) return out(false, 'DATABASE_URL ends with a space or new line.', 'Remove it, save, then redeploy.');
  if (seen.problem) return out(false, seen.problem, 'Fix the value, save, then redeploy.');
  try {
    const s = await siteSchool(db);
    if (!s) return out(false, 'The database has no school yet.', 'Finish the setup wizard in the Vidya staff app.');
    return out(true, '', '');
  } catch (e) {
    const code = (e as { errorCode?: string })?.errorCode;
    const m = redact(String((e as Error)?.message ?? e), raw);
    const said = `${code ?? 'no code'}: ${m.split('\n').map((x) => x.trim()).filter(Boolean).slice(-3).join(' | ')}`.slice(0, 600);
    if (code === 'P1000' || /authentication failed|password/i.test(m)) return out(false, 'The database refused the user name or password.', 'Set the password again in Neon (ALTER ROLE vidya_site PASSWORD ...) and put the same one in DATABASE_URL; then redeploy.', said);
    if (code === 'P1001' || /can't reach|ENOTFOUND/i.test(m)) return out(false, 'The database server cannot be reached.', 'Compare databaseUrlSeen.host below with the host in Neon → Connect.', said);
    if (code === 'P1003' || /does not exist/i.test(m)) return out(false, 'The database name or a table does not exist.', 'Check databaseUrlSeen.database (e.g. neondb), and run pnpm db:deploy on your computer.', said);
    if (/permission denied/i.test(m)) return out(false, 'The website login is not allowed to read a table.', 'Run deploy/website-db-role.sql again in the Neon SQL Editor.', said);
    return out(false, 'Database error.', 'Send the "error" line below.', said);
  }
}

/** What the server got, without the password. */
function describe(raw: string) {
  try {
    const u = new URL(raw.trim());
    const pw = decodeURIComponent(u.password);
    return {
      user: decodeURIComponent(u.username),
      passwordLength: pw.length,
      host: u.hostname,
      port: u.port || '5432',
      database: u.pathname.replace(/^\//, ''),
      options: [...u.searchParams.keys()].join(', '),
      problem: !u.hostname.endsWith('.neon.tech') && u.hostname !== 'localhost' ? 'The host does not end in .neon.tech.' : !pw ? 'There is no password in DATABASE_URL.' : '',
    };
  } catch {
    return { problem: raw ? 'DATABASE_URL is not a valid address (a password with @ : / # ? must be written as %40 %3A %2F %23 %3F).' : '' };
  }
}

/** Remove the password (as written and decoded) from an error message. */
function redact(m: string, raw: string) {
  try {
    const u = new URL(raw.trim());
    for (const p of [u.password, decodeURIComponent(u.password)]) if (p) m = m.split(p).join('***');
  } catch {}
  return m.replace(/(postgres(?:ql)?:\/\/[^:\s]+:)[^@\s]+@/g, '$1***@');
}