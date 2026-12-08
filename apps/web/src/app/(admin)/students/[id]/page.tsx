import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import { LinkButton } from '@/lib/links';
import type { Me } from '@/lib/types';
import { Card, Chip } from '@/components/ui';
import { ProfileDetails } from './details';
import { ParentLoginCard, type ParentLogin } from './parent-login';
import { fmtDate, locale } from '@/lib/money';
import { getLang } from '@/lib/i18n/server';
import { makeT, type Lang } from '@/lib/i18n/core';

export interface StudentDetail {
  id: string;
  admissionNo: string;
  name: string;
  dob: string | null;
  gender: 'MALE' | 'FEMALE' | 'OTHER' | null;
  guardianName: string | null;
  guardianPhone: string | null;
  address: string | null;
  rte: boolean;
  transport: boolean;
  status: 'ACTIVE' | 'LEFT';
  admittedOn: string | null;
  leftOn: string | null;
  leftReason: string | null;
  tcNo: string | null;
  importBatch: { fileName: string; createdAt: string } | null;
  history: { id: string; session: { name: string; status: 'OPEN' | 'CLOSED'; isCurrent: boolean }; cls: string; classSectionId: string; classTeacher: string | null; rollNo: number | null; billedPaise: number; paidPaise: number }[];
  siblings: { id: string; name: string; cls: string | null }[];
  attendance: null | { days: number; present: number; absent: number; late: number; leave: number; pct: number | null; recent: { date: string; status: 'ABSENT' | 'LATE' | 'LEAVE' }[] };
}

// i18n-keys
const markWord = { ABSENT: 'Absent', LATE: 'Late', LEAVE: 'Absent – informed' } as const;

const shortDay = (d: string, lang: Lang) => new Date(d + 'T00:00:00Z').toLocaleDateString(locale(lang), { weekday: lang === 'hi' ? 'long' : 'short', day: 'numeric', month: lang === 'hi' ? 'long' : 'short', timeZone: 'UTC' });

const rs = (p: number) => '₹' + (p / 100).toLocaleString('en-IN');


export default async function StudentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [s, me, cls] = await Promise.all([
    serverApi<StudentDetail>(`/students/${id}`),
    serverApi<Me>('/auth/me'),
    serverApi<{ session: { status: string } | null; classes: { id: string; name: string }[] }>('/school/classes'),
  ]);
  const current = s.history.find((h) => h.session.isCurrent);
  const canEdit = me.user.role === 'OWNER' || me.user.role === 'ADMIN';
  const parentLogin = canEdit ? await serverApi<ParentLogin>(`/students/${id}/parent-login`) : null;
  const lang = await getLang();
  const t = makeT(lang);
  const fmt = (d: string | null) => fmtDate(d, lang);
  const initials = s.name.split(' ').map((w) => w[0]).slice(0, 2).join('');

  return (
    <>
      <Link href="/students" className="min-h-12 content-center self-start">← {t('Students')}</Link>
      <header className="flex flex-wrap items-center gap-4">
        <span className="flex size-16 items-center justify-center rounded-full bg-brand-soft text-[22px] font-bold text-brand">{initials}</span>
        <div className="flex-1">
          <h1 className="m-0 font-display text-[26px] leading-[34px] font-semibold">{s.name}</h1>
          <p className="m-0 text-muted">
            {current ? t('Class {cls}', { cls: current.cls }) : t('Not in a class this session')} · {t('Adm. no.')} {s.admissionNo}
            {s.guardianName ? ` · ${t('parent {name}', { name: s.guardianName })}` : ''}
          </p>
        </div>
        <span className="flex flex-wrap gap-2">
          {s.status === 'LEFT' ? <Chip>{t('Left school')}{s.leftOn ? ` · ${fmt(s.leftOn)}` : ''}</Chip> : <Chip tone="success">✓ {t('Active|student')}</Chip>}
          {s.tcNo && <Chip tone="info">TC {s.tcNo}</Chip>}
          {s.rte && <Chip tone="info">{t('RTE seat')}</Chip>}
          {!s.dob && <Chip tone="warning">! {t('No date of birth')}</Chip>}
        </span>
        <div className="flex flex-wrap gap-3">
          {canEdit && s.status === 'ACTIVE' && <LinkButton href={`/students/${s.id}/leave`}>{t('Leaves school / TC')}</LinkButton>}
          {canEdit && s.status === 'LEFT' && <LinkButton href={s.tcNo ? `/students/${s.id}/tc` : `/students/${s.id}/leave`}>{s.tcNo ? t('Print TC') : t('Issue TC')}</LinkButton>}
          {me.user.role !== 'TEACHER' && (
            <LinkButton href={`/fees/collect?student=${s.id}`} variant={s.status === 'ACTIVE' ? 'primary' : 'secondary'}>{t('Collect fees')}</LinkButton>
          )}
        </div>
      </header>

      {s.attendance && current && (
        <Card className="flex flex-col gap-3">
          <header className="flex flex-wrap items-baseline gap-2">
            <h2 className="m-0 flex-1 font-display text-[21px] font-semibold">{t('Attendance this session')}</h2>
            {s.attendance.pct != null && s.attendance.pct < 75 && s.attendance.days >= 5 && <Chip tone="danger">! {t('Below 75%')}</Chip>}
          </header>
          {s.attendance.days === 0 ? (
            <p className="m-0 text-muted">{t('No attendance taken yet.')}</p>
          ) : (
            <>
              <div className="flex flex-wrap gap-x-8 gap-y-2">
                <span><span className="block text-[28px] leading-8 font-bold tabular-nums">{s.attendance.pct}%</span><span className="text-[14px] text-muted">{t('present')}</span></span>
                <span><span className="block text-[22px] leading-8 font-bold tabular-nums">{t('{a} of {b}', { a: s.attendance.present, b: s.attendance.days })}</span><span className="text-[14px] text-muted">{t('school days in class')}</span></span>
                <span><span className="block text-[22px] leading-8 font-bold tabular-nums">{s.attendance.absent}</span><span className="text-[14px] text-muted">{t('absent')}{s.attendance.leave ? ` ${t('({n} informed)', { n: s.attendance.leave })}` : ''}</span></span>
                {s.attendance.late > 0 && <span><span className="block text-[22px] leading-8 font-bold tabular-nums">{s.attendance.late}</span><span className="text-[14px] text-muted">{t('late')}</span></span>}
              </div>
              {s.attendance.recent.length > 0 && (
                <p className="m-0 flex flex-wrap items-center gap-2 text-[14px]">
                  <span className="text-muted">{t('Recent:')}</span>
                  {s.attendance.recent.map((r) => (
                    <Chip key={r.date} tone={r.status === 'ABSENT' ? 'danger' : r.status === 'LATE' ? 'warning' : 'info'}>{shortDay(r.date, lang)} · {t(markWord[r.status])}</Chip>
                  ))}
                </p>
              )}
            </>
          )}
        </Card>
      )}

      <ProfileDetails
        student={s}
        classes={cls.classes}
        currentClassId={current?.classSectionId ?? ''}
        canEdit={canEdit && s.status === 'ACTIVE'}
        classLocked={!cls.session || cls.session.status === 'CLOSED' ? t('This session is closed') : undefined}
      />

      <Card>
        <h2 className="m-0 mb-1 font-display text-[21px] font-semibold">{t('History in this school')}</h2>
        <p className="m-0 mb-3 text-[14px] text-muted">
          {t('One row per school year. Closed years are read-only. Fees are bills made so far (due shows bills up to now, including this month). Results come later.')}
        </p>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead><tr><th>{t('Year')}</th><th>{t('Class')}</th><th>{t('Class teacher')}</th><th className="text-right">{t('Fees billed')}</th><th className="text-right">{t('Paid')}</th><th className="text-right">{t('Due')}</th><th>{t('Year status')}</th></tr></thead>
            <tbody>
              {s.history.map((h) => (
                <tr key={h.id}>
                  <td className="font-semibold">{h.session.name}</td>
                  <td>{h.cls}</td>
                  <td>{h.classTeacher ?? '—'}</td>
                  <td className="text-right">{rs(h.billedPaise)}</td>
                  <td className="text-right">{rs(h.paidPaise)}</td>
                  <td className="text-right">{h.billedPaise - h.paidPaise > 0 ? <b className="text-danger">{rs(h.billedPaise - h.paidPaise)}</b> : '—'}</td>
                  <td>{h.session.isCurrent ? <Chip tone="brand">{t('Current')}</Chip> : h.session.status === 'CLOSED' ? <Chip>{t('Closed · read-only')}</Chip> : <Chip tone="success">{t('Open')}</Chip>}</td>
                </tr>
              ))}
              {s.history.length === 0 && <tr><td colSpan={7} className="text-center text-muted">{t('No class yet')}</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="mb-0 text-[13px] text-muted">
          {t('Admitted {date}', { date: fmt(s.admittedOn) })}
          {s.importBatch ? ` · ${t('came from “{file}” on {date}', { file: s.importBatch.fileName, date: fmt(s.importBatch.createdAt) })}` : ''}{lang === 'hi' ? '।' : '.'} {t('Every view of this page is kept in the audit log.')}
        </p>
      </Card>

      {parentLogin && <ParentLoginCard studentId={s.id} school={me.school.name} info={parentLogin} canMake={s.status === 'ACTIVE'} />}

      {s.siblings.length > 0 && (
        <Card>
          <h2 className="m-0 mb-2 font-display text-[21px] font-semibold">{t('Family')}</h2>
          <p className="m-0 mb-2 text-[14px] text-muted">{t('Students with the same parent phone')}</p>
          <ul className="m-0 flex list-none flex-col p-0">
            {s.siblings.map((x) => (
              <li key={x.id} className="flex min-h-12 items-center gap-3 border-b border-border last:border-0">
                <Link href={`/students/${x.id}`} className="flex-1 font-semibold">{x.name}</Link>
                <span className="text-muted">{x.cls ? t('Class {cls}', { cls: x.cls }) : ''}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
