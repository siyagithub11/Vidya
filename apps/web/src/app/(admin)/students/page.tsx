import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import { LinkButton } from '@/lib/links';
import { Card, Chip, NeedsSetup, PageHead } from '@/components/ui';
import type { Me } from '@/lib/types';
import { getLang } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n/core';

interface Stats { session: string; active: number; joinedThisMonth: number; leftThisSession: number; rte: number; dobMissing: number }
interface Row { id: string; admissionNo: string; name: string; cls: string | null; guardianName: string | null; guardianPhone: string | null; rte: boolean; status: string; dobMissing: boolean }
interface ListRes { total: number; page: number; pageSize: number; items: Row[] }
interface Classes { classes: { id: string; name: string; students: number }[] }

type Sp = { q?: string; classId?: string; f?: string; page?: string };

export default async function StudentsPage({ searchParams }: { searchParams: Promise<Sp> }) {
  const sp = await searchParams;
  const me = await serverApi<Me>('/auth/me');
  const lang = await getLang();
  const t = makeT(lang);
  if (!me.session) return (<><PageHead title={t('Students')} /><NeedsSetup what={t('add students')} t={t} /></>);
  const f = sp.f === 'rte' || sp.f === 'left' ? sp.f : 'active';
  const page = Math.max(1, Number(sp.page) || 1);
  const qs = new URLSearchParams({ page: String(page), status: f === 'left' ? 'LEFT' : 'ACTIVE' });
  if (f === 'rte') qs.set('rte', '1');
  if (sp.q) qs.set('q', sp.q);
  if (sp.classId && f !== 'left') qs.set('classId', sp.classId);

  const [stats, classes, list] = await Promise.all([
    serverApi<Stats>('/students/stats'),
    serverApi<Classes>('/school/classes'),
    serverApi<ListRes>('/students?' + qs.toString()),
  ]);
  const nf = new Intl.NumberFormat('en-IN');
  const href = (o: Partial<Sp>) => {
    const p = new URLSearchParams();
    const m = { q: sp.q, classId: sp.classId, f, ...o };
    for (const [k, v] of Object.entries(m)) if (v && !(k === 'f' && v === 'active')) p.set(k, String(v));
    const s = p.toString();
    return '/students' + (s ? '?' + s : '');
  };
  const pages = Math.max(1, Math.ceil(list.total / list.pageSize));
  const kpis = [
    { label: t('Active students'), value: stats.active, chip: stats.joinedThisMonth ? <Chip tone="success">✓ {t('{n} joined this month', { n: nf.format(stats.joinedThisMonth) })}</Chip> : null },
    { label: t('Date of birth missing'), value: stats.dobMissing, chip: stats.dobMissing ? <Chip tone="warning">! {t('Needed for UDISE+')}</Chip> : <Chip tone="success">✓ {t('All filled')}</Chip> },
    { label: t('RTE seats'), value: stats.rte, chip: <Chip tone="info">{t('25% quota')}</Chip> },
    { label: t('Left this session'), value: stats.leftThisSession, chip: null },
  ];
  // i18n-keys
  const chips: [string, string][] = [['active', 'Active'], ['rte', 'RTE'], ['left', 'Left school']];

  return (
    <>
      <PageHead
        title={t('Students')}
        sub={t('Session {name}', { name: stats.session })}
        action={
          <div className="flex flex-wrap gap-3">
            {(me.user.role === 'OWNER' || me.user.role === 'ADMIN') && <LinkButton href={`/students/rolls${sp.classId ? `?classId=${sp.classId}` : ''}`}>{t('Roll numbers')}</LinkButton>}
            {(me.user.role === 'OWNER' || me.user.role === 'ADMIN') && <LinkButton href={`/students/parent-logins${sp.classId ? `?classId=${sp.classId}` : ''}`}>{t('Parent logins')}</LinkButton>}
            <LinkButton href="/students/import">{t('Import from Excel')}</LinkButton>
            <LinkButton href="/students/new" variant="primary">+ {t('Add student')}</LinkButton>
          </div>
        }
      />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
        {kpis.map((k) => (
          <Card key={k.label} className="flex flex-col gap-1">
            <span className="text-[14px] text-muted">{k.label}</span>
            <span className="text-[28px] leading-8 font-bold">{nf.format(k.value)}</span>
            {k.chip && <span>{k.chip}</span>}
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {chips.map(([k, label]) => (
          <Link
            key={k}
            href={href({ f: k, page: undefined, classId: k === 'left' ? undefined : sp.classId })}
            aria-current={f === k ? 'true' : undefined}
            className={`inline-flex min-h-12 items-center rounded-full px-4 text-[15px] font-semibold no-underline ${
              f === k ? 'border-2 border-brand bg-brand-soft text-brand' : 'border border-border-strong bg-raised text-ink'
            }`}
          >
            {f === k ? '✓ ' : ''}{t(label)}
          </Link>
        ))}
        <form action="/students" className="ml-auto flex flex-wrap items-center gap-2">
          {f !== 'active' && <input type="hidden" name="f" value={f} />}
          {f !== 'left' && (
            <select name="classId" defaultValue={sp.classId ?? ''} aria-label={t('Class')} className="min-h-12 rounded-md border border-border-strong bg-raised px-3 text-[15px]">
              <option value="">{t('All classes')}</option>
              {classes.classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.students})</option>
              ))}
            </select>
          )}
          <input
            name="q"
            defaultValue={sp.q ?? ''}
            placeholder={t('Name, adm. no. or parent phone')}
            aria-label={t('Search students')}
            className="min-h-12 w-72 rounded-md border border-border-strong bg-raised px-3 text-[15px]"
          />
          <button className="min-h-12 rounded-md border border-border-strong bg-raised px-4 font-semibold text-brand">{t('Search')}</button>
          {(sp.q || sp.classId) && <Link href={href({ q: undefined, classId: undefined, page: undefined })} className="min-h-12 content-center px-2">{t('Clear')}</Link>}
        </form>
      </div>

      <section className="overflow-x-auto rounded-lg border border-border bg-raised">
        <table className="w-full border-collapse">
          <thead>
            <tr><th>{t('Adm. no.')}</th><th>{t('Student')}</th><th>{t('Class')}</th><th>{t('Parent')}</th><th>{t('Phone')}</th><th>{t('Status')}</th></tr>
          </thead>
          <tbody>
            {list.items.map((r) => (
              <tr key={r.id}>
                <td className="text-muted">{r.admissionNo}</td>
                <td><Link href={`/students/${r.id}`} className="font-semibold">{r.name}</Link></td>
                <td>{r.cls ?? '—'}</td>
                <td>{r.guardianName ?? '—'}</td>
                <td>{r.guardianPhone ?? '—'}</td>
                <td className="whitespace-nowrap">
                  <span className="flex flex-wrap gap-1">
                    {r.status === 'LEFT' ? <Chip>{t('Left school')}</Chip> : <Chip tone="success">✓ {t('Active|student')}</Chip>}
                    {r.rte && <Chip tone="info">RTE</Chip>}
                    {r.dobMissing && <Chip tone="warning">! {t('No date of birth')}</Chip>}
                  </span>
                </td>
              </tr>
            ))}
            {list.items.length === 0 && (
              <tr><td colSpan={6} className="py-6 text-center text-muted">
                {sp.q || sp.classId ? t('No student matches this search.') : f === 'active' ? <>{t('No students yet.')} <Link href="/students/import">{t('Import from Excel')}</Link> {t('or')} <Link href="/students/new">{t('add one')}</Link>{lang === 'hi' ? '।' : '.'}</> : t('No students here.')}
              </td></tr>
            )}
          </tbody>
        </table>
      </section>
      <nav aria-label={t('Pages')} className="flex items-center gap-4 text-[15px]">
        <span className="text-muted">
          {t('Showing {from}–{to} of {total} · A–Z', { from: list.items.length ? nf.format((page - 1) * list.pageSize + 1) : 0, to: nf.format((page - 1) * list.pageSize + list.items.length), total: nf.format(list.total) })}
        </span>
        <span className="flex-1" />
        {page > 1 && <Link href={href({ page: String(page - 1) })} className="min-h-12 content-center">{t('← Previous')}</Link>}
        {page < pages && <Link href={href({ page: String(page + 1) })} className="min-h-12 content-center">{t('Next →')}</Link>}
      </nav>
    </>
  );
}
