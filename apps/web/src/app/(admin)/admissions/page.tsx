import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import { LinkButton } from '@/lib/links';
import { Banner, Card, Chip, NeedsSetup, PageHead } from '@/components/ui';
import { fmtDate } from '@/lib/money';
import { getLang } from '@/lib/i18n/server';
import { makeT, type T } from '@/lib/i18n/core';
import type { Me } from '@/lib/types';
import { GRADES, gradeLabel, stageLabel, type Docs, type Stage } from './types';

interface Item {
  id: string; childName: string; grade: string; rte: boolean; guardianName: string | null; phone: string; status: Stage;
  visitOn: string | null; touchedAt: string; createdAt: string; documents: Docs; stale: boolean; student: { id: string; admissionNo: string } | null;
}
interface Board {
  session: { name: string; status: string };
  counts: Record<Stage, number>;
  staleCount: number; staleDays: number;
  grades: { grade: string; label: string; open: number; admitted: number; students: number }[];
  items: Item[];
}

const COLS: Stage[] = ['ENQUIRY', 'VISIT', 'FORM', 'ADMITTED'];
// i18n-keys
const colNote: Record<Stage, string> = { ENQUIRY: 'Call them back the same day', VISIT: 'Show the school', FORM: 'Collect documents, then admit', ADMITTED: 'This session', NOT_JOINING: '' };

const ago = (d: string, t: T) => {
  const days = Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
  return days <= 0 ? t('today') : days === 1 ? t('yesterday') : t('{n} days ago', { n: days });
};
const docsLeft = (d: Docs) => (['birth', 'address', 'photo'] as const).filter((k) => !d[k]).length;

export default async function AdmissionsPage({ searchParams }: { searchParams: Promise<{ q?: string; grade?: string; show?: string }> }) {
  const sp = await searchParams;
  const lang = await getLang();
  const t = makeT(lang);
  const me = await serverApi<Me>('/auth/me');
  if (!me.session) return (<><PageHead title={t('Admissions')} /><NeedsSetup what={t('take admissions')} t={t} /></>);
  const qs = new URLSearchParams();
  if (sp.q) qs.set('q', sp.q);
  if (sp.grade) qs.set('grade', sp.grade);
  const b = await serverApi<Board>('/admissions?' + qs);
  const canEdit = (me.user.role === 'OWNER' || me.user.role === 'ADMIN') && b.session.status === 'OPEN';
  const closed = b.items.filter((i) => i.status === 'NOT_JOINING');
  const families = b.items.length;
  const count = sp.q || sp.grade
    ? t(families === 1 ? '{n} family match' : '{n} families match', { n: families })
    : t(families === 1 ? '{n} family this session' : '{n} families this session', { n: families });

  return (
    <>
      <PageHead
        title={t('Admissions')}
        sub={t('Session {name} · {count} · move a family on when the next step is done', { name: b.session.name, count })}
        action={canEdit ? <LinkButton href="/admissions/new" variant="primary">+ {t('New admission')}</LinkButton> : undefined}
      />

      {b.staleCount > 0 && (
        <Banner tone="warning">
          <b>! {t(b.staleCount === 1 ? '{n} enquiry not called in {days} days.' : '{n} enquiries not called in {days} days.', { n: b.staleCount, days: b.staleDays })}</b> {t('Families who are called back the same day join twice as often.')}
        </Banner>
      )}

      <form action="/admissions" className="flex flex-wrap items-center gap-2">
        <select name="grade" defaultValue={sp.grade ?? ''} aria-label={t('Class')} className="min-h-12 rounded-md border border-border-strong bg-raised px-3 text-[15px]">
          <option value="">{t('All classes')}</option>
          {GRADES.map((g) => <option key={g} value={g}>{gradeLabel(g, t)}</option>)}
        </select>
        <input name="q" defaultValue={sp.q ?? ''} placeholder={t('Child, parent or phone')} aria-label={t('Search admissions')} className="min-h-12 w-64 rounded-md border border-border-strong bg-raised px-3 text-[15px]" />
        <button className="min-h-12 rounded-md border border-border-strong bg-raised px-4 font-semibold text-brand">{t('Search')}</button>
        {(sp.q || sp.grade) && <Link href="/admissions" className="min-h-12 content-center px-2">{t('Clear')}</Link>}
      </form>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {COLS.map((c) => {
          const items = b.items.filter((i) => i.status === c);
          // "{link}" is left in place by t() and becomes the Students link.
          const [moreBefore, moreAfter] = t('and {n} more. See {link}.', { n: items.length - 8 }).split('{link}');
          return (
            <section key={c} aria-label={t(stageLabel[c])} className="flex flex-col gap-2 rounded-lg bg-sunken p-3">
              <header className="px-1">
                <h2 className="m-0 text-[16px] font-bold">{t(stageLabel[c])} <span className="text-[14px] font-semibold text-muted">{items.length}</span></h2>
                <p className="m-0 text-[13px] text-muted">{colNote[c] && t(colNote[c])}</p>
              </header>
              {items.slice(0, c === 'ADMITTED' ? 8 : 50).map((i) => (
                <Link key={i.id} href={`/admissions/${i.id}`} className="flex flex-col gap-1 rounded-md border border-border bg-raised p-3 text-ink no-underline shadow-card hover:border-brand">
                  <span className="font-semibold text-brand">{i.childName}</span>
                  <span className="text-[14px] text-muted">{gradeLabel(i.grade, t)} · {i.guardianName ?? t('parent')} · {i.phone}</span>
                  <span className="flex flex-wrap gap-1">
                    {i.stale && <Chip tone="danger">! {t('Not called · {when}', { when: ago(i.touchedAt, t) })}</Chip>}
                    {!i.stale && c !== 'ADMITTED' && <span className="text-[13px] text-muted">{t('Last step {when}', { when: ago(i.touchedAt, t) })}</span>}
                    {c === 'VISIT' && i.visitOn && <Chip tone="info">{t('Visit {date}', { date: fmtDate(i.visitOn, lang) })}</Chip>}
                    {c === 'FORM' && (docsLeft(i.documents) ? <Chip tone="warning">{t(docsLeft(i.documents) === 1 ? '{n} document pending' : '{n} documents pending', { n: docsLeft(i.documents) })}</Chip> : <Chip tone="success">✓ {t('Documents in')}</Chip>)}
                    {c === 'ADMITTED' && i.student && <Chip tone="success">✓ {t('Adm. no.')} {i.student.admissionNo}</Chip>}
                    {i.rte && <Chip tone="info">RTE</Chip>}
                  </span>
                </Link>
              ))}
              {!items.length && <p className="m-0 px-1 py-3 text-[14px] text-muted">{t('None')}</p>}
              {c === 'ADMITTED' && items.length > 8 && <p className="m-0 px-1 text-[14px] text-muted">{moreBefore}<Link href="/students">{t('Students')}</Link>{moreAfter}</p>}
            </section>
          );
        })}
      </div>

      {closed.length > 0 && (
        <details open={sp.show === 'closed'} className="rounded-lg border border-border bg-raised p-4">
          <summary className="min-h-12 cursor-pointer content-center font-semibold">{t('Not joining ({n})', { n: closed.length })}</summary>
          <ul className="m-0 flex list-none flex-col p-0">
            {closed.map((i) => (
              <li key={i.id} className="flex min-h-12 flex-wrap items-center gap-3 border-b border-border last:border-0">
                <Link href={`/admissions/${i.id}`} className="font-semibold">{i.childName}</Link>
                <span className="text-muted">{gradeLabel(i.grade, t)} · {i.phone}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <Card>
        <h2 className="m-0 mb-1 font-display text-[21px] font-semibold">{t('By class')}</h2>
        <p className="m-0 mb-3 text-[14px] text-muted">{t('Children in each class now, families still deciding, and children admitted through Vidya this session. Seat limits per class come later.')}</p>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead><tr><th>{t('Class')}</th><th className="text-right">{t('Students now')}</th><th className="text-right">{t('In progress')}</th><th className="text-right">{t('Admitted this session')}</th></tr></thead>
            <tbody>
              {b.grades.map((g) => (
                <tr key={g.grade}>
                  <td><Link href={`/admissions?grade=${encodeURIComponent(g.grade)}`} className="font-semibold">{gradeLabel(g.grade, t)}</Link></td>
                  <td className="text-right tabular-nums">{g.students}</td>
                  <td className="text-right tabular-nums">{g.open || '—'}</td>
                  <td className="text-right tabular-nums">{g.admitted || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
