import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import { Banner, Card, Chip } from '@/components/ui';
import { fmtDate, locale } from '@/lib/money';
import { getLang } from '@/lib/i18n/server';
import { makeT, type Lang } from '@/lib/i18n/core';
import type { Me } from '@/lib/types';
import { AdmissionForm } from '../admission-form';
import { stageLabel, gradeLabel, type Admission, type ClassOpt } from '../types';
import { StageActions } from './stage-actions';

const when = (d: string, lang: Lang) => new Date(d).toLocaleString(locale(lang), { day: 'numeric', month: lang === 'hi' ? 'long' : 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

export default async function AdmissionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const lang = await getLang();
  const t = makeT(lang);
  const [a, me, cls] = await Promise.all([
    serverApi<Admission>(`/admissions/${id}`),
    serverApi<Me>('/auth/me'),
    serverApi<{ classes: ClassOpt[] }>('/school/classes'),
  ]);
  const canEdit = (me.user.role === 'OWNER' || me.user.role === 'ADMIN') && me.session?.status === 'OPEN';
  const open = a.status !== 'ADMITTED' && a.status !== 'NOT_JOINING';
  // "{link}" is left in place by t() and becomes the profile link.
  const [doneBefore, doneAfter] = t('The admission is done. Change the child’s details on the {link}.').split('{link}');
  const tone = a.status === 'ADMITTED' ? 'success' : a.status === 'NOT_JOINING' ? 'neutral' : 'brand';

  return (
    <>
      <Link href="/admissions" className="min-h-12 content-center self-start">← {t('Admissions')}</Link>
      <header className="flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <h1 className="m-0 font-display text-[26px] leading-[34px] font-semibold">{a.childName}</h1>
          <p className="m-0 text-muted">
            {t('{cls} · parent {parent} · {phone} · added {date} by {by}', { cls: gradeLabel(a.grade, t), parent: a.guardianName ?? '—', phone: a.phone, date: fmtDate(a.createdAt, lang), by: a.createdBy.name })}
          </p>
        </div>
        <span className="flex flex-wrap gap-2">
          <Chip tone={tone}>{a.status === 'ADMITTED' ? '✓ ' : ''}{t(stageLabel[a.status])}{a.status === 'VISIT' && a.visitOn ? ` · ${fmtDate(a.visitOn, lang)}` : ''}</Chip>
          {a.rte && <Chip tone="info">{t('RTE seat')}</Chip>}
        </span>
      </header>

      {sp.saved && open && <Banner tone="success">✓ {t('Saved as {stage}. Admit the child from here when the family is ready.', { stage: t(stageLabel[a.status]).toLowerCase() })}</Banner>}
      {a.status === 'ADMITTED' && a.student && (
        <Banner tone="success">
          ✓ {t('Admitted')} · {t('adm. no.')} <b>{a.student.admissionNo}</b>{a.student.cls ? ` · ${a.student.cls}` : ''}. <Link href={`/students/${a.student.id}`}>{t('Open student profile')}</Link> · <Link href={`/fees/collect?student=${a.student.id}`}>{t('Collect fees')}</Link>
        </Banner>
      )}
      {a.status === 'NOT_JOINING' && <Banner tone="warning">{t('Not joining: {reason}', { reason: a.closedReason })}</Banner>}

      {canEdit && a.status !== 'ADMITTED' && <StageActions id={a.id} status={a.status} childName={a.childName} />}

      {a.status === 'ADMITTED' ? (
        <Card><p className="m-0">{doneBefore}<Link href={`/students/${a.student?.id}`}>{t('student profile')}</Link>{doneAfter}</p></Card>
      ) : (
        <AdmissionForm admission={a} classes={cls.classes} sessionStartYear={Number((me.session?.name ?? '2026').slice(0, 4))} canEdit={canEdit && a.status !== 'NOT_JOINING'} />
      )}

      <Card>
        <h2 className="m-0 mb-2 font-display text-[21px] font-semibold">{t('What happened')}</h2>
        <ul className="m-0 flex list-none flex-col p-0">
          {a.history.map((h) => (
            <li key={h.id} className="flex min-h-12 items-center gap-4 border-b border-border last:border-0">
              <span className="w-32 shrink-0 text-[14px] text-muted">{when(h.at, lang)}</span><span>{h.summary}</span>
            </li>
          ))}
          {!a.history.length && <li className="text-muted">{t('Nothing yet.')}</li>}
        </ul>
      </Card>
    </>
  );
}
