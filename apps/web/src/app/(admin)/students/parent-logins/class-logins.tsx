'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import { useLang, useT } from '@/lib/i18n/client';
import { fmtDate } from '@/lib/money';
import { Banner, Button, Card, Chip } from '@/components/ui';
import { ParentSlip, type Slip } from '@/components/parent-slip';

export interface ClassRows {
  cls: string;
  closed: boolean;
  rows: { id: string; name: string; admissionNo: string; rollNo: number | null; guardianName: string | null; guardianPhone: string | null; account: null | { active: boolean; mustChange: boolean; lastLoginAt: string | null } }[];
}

export function ClassLogins({ classId, r, school }: { classId: string; r: ClassRows; school: string }) {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const [slips, setSlips] = useState<Slip[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const todo = new Set(r.rows.filter((x) => x.guardianPhone && !x.account).map((x) => x.guardianPhone)).size;
  const noPhone = r.rows.filter((x) => !x.guardianPhone).length;
  const inUse = r.rows.filter((x) => x.account?.active && !x.account.mustChange).length;

  async function makeAll() {
    setBusy(true); setError(null);
    try {
      const res = await api<{ slips: Slip[] }>(`/parent-logins/classes/${classId}`, { method: 'POST' });
      setSlips(res.slips);
      router.refresh();
    } catch (e) { setError(e instanceof ApiError ? e.message : t('Something went wrong. Please try again.')); } finally { setBusy(false); }
  }

  return (
    <>
      {error && <Banner tone="danger">! {error}</Banner>}
      {slips && (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3 print:hidden">
            <Banner tone="success">✓ {slips.length === 1 ? t('{n} login made. Print the slip now: the password is shown only once.', { n: 1 }) : t('{n} logins made. Print the slips now: the passwords are shown only once.', { n: slips.length })}</Banner>
            {slips.length > 0 && <Button type="button" onClick={() => window.print()}>{t('Print slips')}</Button>}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 print:grid-cols-2">
            {slips.map((s) => <ParentSlip key={s.phone} slip={s} school={school} />)}
          </div>
        </section>
      )}
      <Card className="flex flex-col gap-3 print:hidden">
        <header className="flex flex-wrap items-center gap-3">
          <h2 className="m-0 flex-1 font-display text-[21px] font-semibold">{t('Class {cls}', { cls: r.cls })}</h2>
          <span className="text-[14px] text-muted">{t('{a} of {b} parents using the app', { a: inUse, b: r.rows.length })}</span>
          {todo > 0 && !r.closed && <Button type="button" disabled={busy} onClick={makeAll}>{busy ? t('Saving…') : t('Make logins for {n} parents', { n: todo })}</Button>}
        </header>
        {noPhone > 0 && <p className="m-0 text-[14px] text-warning">! {t('{n} students have no parent phone. Add it on the student’s page first.', { n: noPhone })}</p>}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead><tr><th>{t('Roll no.')}</th><th>{t('Student')}</th><th>{t('Parent')}</th><th>{t('Phone')}</th><th>{t('Parent app')}</th></tr></thead>
            <tbody>
              {r.rows.map((x) => (
                <tr key={x.id}>
                  <td className="tabular-nums">{x.rollNo ?? '—'}</td>
                  <td><Link href={`/students/${x.id}`} className="font-semibold">{x.name}</Link></td>
                  <td>{x.guardianName ?? '—'}</td>
                  <td className="tabular-nums">{x.guardianPhone ?? '—'}</td>
                  <td>
                    {!x.guardianPhone ? <span className="text-muted">—</span>
                      : !x.account ? <Chip>{t('No login yet')}</Chip>
                      : !x.account.active ? <Chip tone="danger">{t('Turned off')}</Chip>
                      : x.account.mustChange ? <Chip tone="warning">{t('Waiting for first login')}</Chip>
                      : <Chip tone="success">✓ {x.account.lastLoginAt ? t('last login {date}', { date: fmtDate(x.account.lastLoginAt, lang) }) : t('In use')}</Chip>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="m-0 text-[13px] text-muted">{t('Brothers and sisters with the same parent phone share one login. To give a parent a new password, open the student’s page.')}</p>
      </Card>
    </>
  );
}
