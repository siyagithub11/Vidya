'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import { useLang, useT } from '@/lib/i18n/client';
import { fmtDate } from '@/lib/money';
import { Banner, Button, Card, Chip } from '@/components/ui';
import { ParentSlip, type Slip } from '@/components/parent-slip';

export interface ParentLogin {
  phone: string | null;
  account: null | { active: boolean; mustChange: boolean; lastLoginAt: string | null; createdAt: string };
  children: { id: string; name: string; cls: string | null }[];
}

/** Student profile card: make, reset or turn off the parent's login. One login per parent phone, shared by brothers and sisters. */
export function ParentLoginCard({ studentId, school, info, canMake }: { studentId: string; school: string; info: ParentLogin; canMake: boolean }) {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const [slip, setSlip] = useState<Slip | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const a = info.account;

  async function run(fn: () => Promise<unknown>) {
    setBusy(true); setError(null);
    try { await fn(); router.refresh(); } catch (e) { setError(e instanceof ApiError ? e.message : t('Something went wrong. Please try again.')); } finally { setBusy(false); }
  }
  const make = () => run(async () => setSlip(await api<Slip>(`/students/${studentId}/parent-login`, { method: 'POST' })));
  const toggle = (active: boolean) => run(() => api(`/students/${studentId}/parent-login`, { method: 'PATCH', body: { active } }));

  return (
    <Card className="flex flex-col gap-3">
      <header className="flex flex-wrap items-center gap-2">
        <h2 className="m-0 flex-1 font-display text-[21px] font-semibold">{t('Parent app login')}</h2>
        {!a ? <Chip>{t('No login yet')}</Chip> : !a.active ? <Chip tone="danger">{t('Turned off')}</Chip> : a.mustChange ? <Chip tone="warning">{t('Waiting for first login')}</Chip> : <Chip tone="success">✓ {t('In use')}</Chip>}
      </header>
      {error && <Banner tone="danger">! {error}</Banner>}
      {!info.phone ? (
        <p className="m-0 text-muted">{t('Add the parent’s phone number to the student first.')}</p>
      ) : (
        <>
          <p className="m-0 text-[15px]">
            {t('The parent logs in with {phone} and sees attendance, fees and receipts.', { phone: info.phone })}
            {info.children.length > 1 && ` ${t('Same login for: {names}.', { names: info.children.map((c) => c.name).join(', ') })}`}
          </p>
          {a && (
            <p className="m-0 text-[14px] text-muted">
              {t('Made {date}', { date: fmtDate(a.createdAt, lang) })}
              {a.lastLoginAt ? ` · ${t('last login {date}', { date: fmtDate(a.lastLoginAt, lang) })}` : ` · ${t('not logged in yet')}`}
            </p>
          )}
          {slip && (
            <div className="flex flex-col gap-2">
              <Banner tone="success">✓ {t('Give this slip to the parent. The password is shown only now.')}</Banner>
              <ParentSlip slip={slip} school={school} />
            </div>
          )}
          {canMake && (
            <div className="flex flex-wrap gap-3">
              {slip ? (
                <Button type="button" variant="secondary" onClick={() => window.print()}>{t('Print slip')}</Button>
              ) : (
                <Button type="button" disabled={busy} onClick={make} variant={a ? 'secondary' : 'primary'}>{a ? t('Give a new password') : t('Make parent login')}</Button>
              )}
              {a && (a.active
                ? <Button type="button" variant="secondary" disabled={busy} onClick={() => toggle(false)}>{t('Turn off')}</Button>
                : <Button type="button" variant="secondary" disabled={busy} onClick={() => toggle(true)}>{t('Turn on')}</Button>)}
              <Link href="/students/parent-logins" className="min-h-12 content-center text-[15px]">{t('Whole class at once →')}</Link>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
