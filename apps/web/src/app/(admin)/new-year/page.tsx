import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import type { Me } from '@/lib/types';
import { Banner, Card, Chip, PageHead } from '@/components/ui';
import { getLang } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n/core';
import { fmtDate } from '@/lib/money';
import { LinkButton } from '@/lib/links';
import { PrepareButton, StartButton } from './actions';
import type { Overview } from './types';

export default async function NewYearPage({ searchParams }: { searchParams: Promise<{ started?: string; n?: string }> }) {
  const sp = await searchParams;
  const [me, lang] = await Promise.all([serverApi<Me>('/auth/me'), getLang()]);
  const t = makeT(lang);
  if (me.user.role !== 'OWNER' && me.user.role !== 'ADMIN') return (<><PageHead title={t('Next school year')} /><Card><p className="m-0">{t('Only the owner and the office can start the next school year.')}</p></Card></>);
  const o = await serverApi<Overview>('/new-year');
  const withKids = o.classes.filter((c) => c.students > 0);
  const notSaved = withKids.filter((c) => !c.saved);
  const nextName = o.nextName;
  const tooEarly = o.next ? o.next.daysToStart > 0 : true;
  const step = (n: number, done: boolean) => <span className={`flex size-9 shrink-0 items-center justify-center rounded-full text-[16px] font-bold ${done ? 'bg-success text-on-brand' : 'bg-brand-soft text-brand'}`}>{done ? '✓' : n}</span>;

  return (
    <>
      <PageHead title={t('Next school year')} sub={t('Three steps: make next year’s session, decide each student’s class, then start the new year. This year ({name}) ends on {date}.', { name: o.current.name, date: fmtDate(o.current.endsOn, lang) })} />

      {sp.started && (
        <Banner tone="success">
          ✓ {t('{name} has started with {n} students. Make this month’s bills in Fees.', { name: sp.started, n: Number(sp.n ?? 0) })}{' '}
          <Link href="/fees">{t('Fees')} →</Link>
        </Banner>
      )}
      <Card className="flex flex-col gap-3">
        <header className="flex items-center gap-3">{step(1, !!o.next)}<h2 className="m-0 font-display text-[21px] font-semibold">{t('Make session {name}', { name: o.next?.name ?? nextName })}</h2></header>
        {o.next ? (
          <p className="m-0">{t('Made: {from} to {to}. {n} classes with the same class teachers, and this year’s fee amounts. Change fees in Fees → Fee structure after the new year starts.', { from: fmtDate(o.next.startsOn, lang), to: fmtDate(o.next.endsOn, lang), n: o.next.classes.length })}</p>
        ) : (
          <>
            <p className="m-0">{t('Copies this year’s classes, class teachers and fee amounts into {name}. Nothing in this year changes.', { name: nextName })}</p>
            <PrepareButton name={nextName} />
          </>
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <header className="flex items-center gap-3">{step(2, !!o.next && notSaved.length === 0)}<h2 className="m-0 font-display text-[21px] font-semibold">{t('Decide each student’s class')}</h2></header>
        <p className="m-0 text-[15px]">{t('Everyone goes to the next class by default. Change only students who stay in the same class or are not coming back. Students of the last class pass out.')}</p>
        {!o.next ? <p className="m-0 text-muted">{t('Do step 1 first.')}</p> : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead><tr><th>{t('Class')}</th><th>{t('Students')}</th><th>{t('In a class next year')}</th><th>{t('Status')}</th><th /></tr></thead>
              <tbody>
                {withKids.map((c) => (
                  <tr key={c.id}>
                    <td className="font-semibold">{c.name}</td>
                    <td className="tabular-nums">{c.students}</td>
                    <td className="tabular-nums">{c.saved ? c.placed : '—'}</td>
                    <td>{c.saved ? <Chip tone="success">✓ {t('Planned')}</Chip> : <Chip tone="warning">{t('Not planned yet')}</Chip>}</td>
                    <td className="text-right"><LinkButton href={`/new-year/${c.id}`} variant={c.saved ? 'secondary' : 'primary'}>{c.saved ? t('Change') : t('Plan')}</LinkButton></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <header className="flex items-center gap-3">{step(3, false)}<h2 className="m-0 font-display text-[21px] font-semibold">{t('Start {name}', { name: o.next?.name ?? nextName })}</h2></header>
        <ul className="m-0 flex flex-col gap-1 pl-5 text-[15px]">
          <li>{t('{name} becomes the current year. Attendance, bills and receipts from then on are for it.', { name: o.next?.name ?? nextName })}</li>
          <li>{t('{name} is closed: it can be seen and printed, but not changed.', { name: o.current.name })}</li>
          <li>{t('Unpaid fees of {name} still show for each student, marked “{name}”, and are collected at the counter as usual.', { name: o.current.name })}</li>
          <li>{t('Students not coming back show as “Not in a class”. Use Leaves school / TC for them.')}</li>
        </ul>
        {o.next && notSaved.length > 0 && <Banner tone="warning">! {t('Plan these classes first: {list}.', { list: notSaved.map((c) => c.name).join(', ') })}</Banner>}
        {o.next && notSaved.length === 0 && tooEarly && <Banner tone="info">{t('You can start the new year on {date}. Until then, attendance and fees go on in this year.', { date: fmtDate(o.next.startsOn, lang) })}</Banner>}
        {o.next && <StartButton name={o.next.name} old={o.current.name} disabled={notSaved.length > 0 || tooEarly} />}
      </Card>
      <p className="m-0 text-[13px] text-muted">{t('Every step is kept in the audit log.')} <Link href="/settings/audit">{t('Audit log')} →</Link></p>
    </>
  );
}
