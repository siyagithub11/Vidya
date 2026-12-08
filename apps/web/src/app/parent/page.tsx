import Link from 'next/link';
import { redirect } from 'next/navigation';
import { parentApi, type ParentMe } from '@/lib/parent-api';
import { getLang } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n/core';
import { fmtDate, rs } from '@/lib/money';
import { Card, Chip } from '@/components/ui';
import { TopBar } from './top-bar';
import { markSign, markTone, markWord } from './marks';

export default async function ParentHome() {
  const [me, lang] = await Promise.all([parentApi<ParentMe>('/me'), getLang()]);
  if (me.parent.mustChange) redirect('/parent/password');
  const t = makeT(lang);
  const today = new Date().toISOString();
  return (
    <>
      <TopBar school={me.school.name} />
      <main className="flex flex-col gap-4 p-4">
        <div>
          <h1 className="m-0 font-display text-[24px] font-semibold">{me.children.length === 1 ? t('Your child') : t('Your children')}</h1>
          <p className="m-0 text-[14px] text-muted">{t('Today, {date}', { date: fmtDate(today, lang) })}</p>
        </div>
        {me.children.length === 0 && (
          <Card>
            <p className="m-0">{t('No student of this school has your phone number as the parent phone.')}</p>
            <p className="m-0 mt-1 text-[14px] text-muted">{t('If this is wrong, ask the school office to check the parent phone on your child’s record.')}</p>
          </Card>
        )}
        {me.children.map((c) => (
          <Link key={c.id} href={`/parent/child/${c.id}`} className="block rounded-lg text-ink no-underline">
            <Card className="flex flex-col gap-3 hover:border-brand">
              <div className="flex items-center gap-3">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[18px] font-bold text-brand">{c.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}</span>
                <div className="min-w-0 flex-1">
                  <div className="font-display text-[20px] leading-tight font-semibold">{c.name}</div>
                  <div className="text-[14px] text-muted">{c.cls ? t('Class {cls}', { cls: c.cls }) : t('Not in a class this session')} · {t('Adm. no.')} {c.admissionNo}</div>
                </div>
                <span aria-hidden className="text-[22px] text-muted">›</span>
              </div>
              <div className="grid grid-cols-2 gap-3 border-t border-border pt-3">
                <div>
                  <div className="text-[13px] text-muted">{t('Today’s attendance')}</div>
                  {c.today.status ? (
                    <Chip tone={markTone[c.today.status]}>{markSign[c.today.status]} {t(markWord[c.today.status])}</Chip>
                  ) : c.today.closed ? (
                    <span className="text-[15px]">{t('School closed: {why}', { why: t(c.today.closed) })}</span>
                  ) : (
                    <span className="text-[15px] text-muted">{t('Not taken yet')}</span>
                  )}
                </div>
                <div>
                  <div className="text-[13px] text-muted">{t('Fees due')}</div>
                  {c.dues.totalPaise > 0 ? (
                    <span className={`text-[18px] font-bold tabular-nums ${c.dues.overdue ? 'text-danger' : ''}`}>{rs(c.dues.totalPaise)}{c.dues.overdue ? ` · ${t('overdue')}` : ''}</span>
                  ) : (
                    <Chip tone="success">✓ {t('Nothing due')}</Chip>
                  )}
                </div>
              </div>
            </Card>
          </Link>
        ))}
        <Card className="flex flex-col gap-1 text-[14px]">
          <b>{me.school.name}</b>
          {[me.school.address, me.school.city].filter(Boolean).length > 0 && <span className="text-muted">{[me.school.address, me.school.city].filter(Boolean).join(', ')}</span>}
          {me.school.phone && <a href={`tel:${me.school.phone}`} className="min-h-12 content-center font-semibold">{t('Call the school: {phone}', { phone: me.school.phone })}</a>}
          <Link href="/parent/password" className="min-h-12 content-center">{t('Change password')}</Link>
        </Card>
      </main>
    </>
  );
}
