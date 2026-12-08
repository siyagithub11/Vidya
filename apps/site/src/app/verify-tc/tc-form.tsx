'use client';
import { useState, type FormEvent } from 'react';
import { api, ApiError } from '@/lib/api';
import { useLang, useT } from '@/lib/i18n/client';
import { fmtDate } from '@/lib/money';
import { Icon } from '../_c/icons';

type R = { valid: false } | { valid: true; name: string; cls: string | null; session: string | null; issuedOn: string | null; school: string };

export function TcForm() {
  const t = useT();
  const lang = useLang();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<R | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const q = new URLSearchParams({ no: String(f.get('no') ?? ''), name: String(f.get('name') ?? '') });
    setBusy(true); setErr(null); setRes(null);
    try { setRes(await api<R>(`/site/tc?${q}`)); }
    catch (x) { setErr(x instanceof ApiError ? (x.fields[0]?.message ?? x.message) : t('Could not check. Check your internet and try again.')); }
    finally { setBusy(false); }
  }
  const input = 'min-h-12 w-full rounded-md border border-border-strong bg-raised px-3 text-[17px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/30';

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={submit} className="grid gap-4 rounded-lg border border-border bg-raised p-5 shadow-card sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:p-6">
        <label className="flex flex-col gap-1"><span className="font-semibold">{t('TC number')}</span><input name="no" required maxLength={40} autoComplete="off" className={input} /></label>
        <label className="flex flex-col gap-1"><span className="font-semibold">{t('Student’s first name')}</span><input name="name" required maxLength={60} autoComplete="off" className={input} /></label>
        <button disabled={busy} className="min-h-12 cursor-pointer rounded-md bg-brand px-6 font-semibold text-on-brand hover:bg-brand-hover disabled:opacity-60">{busy ? t('Checking…') : t('Check')}</button>
      </form>
      {err && <p role="alert" className="m-0 rounded-md bg-danger-soft p-3 text-danger">{err}</p>}
      {res && (res.valid ? (
        <div role="status" className="rounded-lg border border-success/40 bg-success-soft p-5">
          <p className="m-0 flex items-center gap-2 font-display text-[21px] font-bold text-success"><Icon name="check" />{t('This TC is genuine')}</p>
          <dl className="m-0 mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[16px]">
            <dt className="text-muted">{t('Student')}</dt><dd className="m-0 font-semibold">{res.name}</dd>
            {res.cls && <><dt className="text-muted">{t('Last class')}</dt><dd className="m-0 font-semibold">{t(res.cls)}{res.session ? ` · ${res.session}` : ''}</dd></>}
            {res.issuedOn && <><dt className="text-muted">{t('Issued on')}</dt><dd className="m-0 font-semibold">{fmtDate(res.issuedOn, lang)}</dd></>}
            <dt className="text-muted">{t('School')}</dt><dd className="m-0 font-semibold">{res.school}</dd>
          </dl>
        </div>
      ) : (
        <div role="status" className="rounded-lg border border-danger/40 bg-danger-soft p-5">
          <p className="m-0 font-display text-[21px] font-bold text-danger">{t('No matching TC found')}</p>
          <p className="m-0 mt-1">{t('Check the TC number and first name, or call the school office to confirm.')}</p>
        </div>
      ))}
    </div>
  );
}
