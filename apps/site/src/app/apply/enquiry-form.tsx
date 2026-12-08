'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, ApiError } from '@/lib/api';
import { useT } from '@/lib/i18n/client';
import { Icon } from '../_c/icons';

type Grade = { grade: string; label: string };

export function EnquiryForm({ grades, school, open }: { grades: Grade[]; school: string; open: boolean }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [done, setDone] = useState<string | null>(null);
  const doneRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (done) doneRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [done]);

  if (!open) {
    return (
      <div className="rounded-lg border border-border bg-raised p-6 text-center">
        <Icon name="clock" size={32} className="mx-auto text-muted" />
        <p className="m-0 mt-2 font-semibold">{t('Online enquiries are closed right now.')}</p>
        <p className="m-0 mt-1 text-muted">{t('Please call or visit the school office.')}</p>
      </div>
    );
  }

  if (done) {
    return (
      <div ref={doneRef} role="status" className="rounded-lg border border-success/40 bg-success-soft p-6 text-center">
        <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-success text-white"><Icon name="check" size={30} /></span>
        <p className="m-0 mt-3 font-display text-[22px] font-bold">{t('Thank you! We got your enquiry.')}</p>
        <p className="m-0 mt-1">{t('{school} will call you on {phone} within two working days.', { school, phone: done })}</p>
        <button type="button" onClick={() => setDone(null)} className="mt-4 min-h-12 cursor-pointer rounded-md border border-border-strong bg-raised px-5 font-semibold text-brand">{t('Send another enquiry')}</button>
      </div>
    );
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v)]));
    if (!body.message) delete body.message;
    setBusy(true); setErr(null); setFields({});
    try {
      await api('/site/enquiry', { body });
      setDone(body.phone);
    } catch (x) {
      if (x instanceof ApiError) {
        setErr(x.fields.length ? t('Please fix the marked fields.') : x.message);
        setFields(Object.fromEntries(x.fields.map((q) => [q.field, q.message])));
      } else setErr(t('Could not send. Check your internet and try again.'));
    } finally { setBusy(false); }
  }

  const input = 'min-h-12 w-full rounded-md border border-border-strong bg-raised px-3 text-[17px] outline-none focus:border-brand focus:ring-2 focus:ring-brand/30';
  const F = ({ name, label, children }: { name: string; label: string; children: React.ReactNode }) => (
    <label className="flex flex-col gap-1">
      <span className="font-semibold">{label}</span>
      {children}
      {fields[name] && <span className="text-[14px] text-danger">{fields[name]}</span>}
    </label>
  );

  return (
    <form onSubmit={submit} noValidate className="grid gap-4 rounded-lg border border-border bg-raised p-5 shadow-card sm:grid-cols-2 sm:p-6">
      <F name="childName" label={t('Child’s name')}><input name="childName" required maxLength={100} autoComplete="off" className={input} aria-invalid={!!fields.childName} /></F>
      <F name="grade" label={t('Class wanted')}>
        <select name="grade" required defaultValue="" className={input} aria-invalid={!!fields.grade}>
          <option value="" disabled>{t('Pick a class')}</option>
          {grades.map((g) => <option key={g.grade} value={g.grade}>{t(g.label)}</option>)}
        </select>
      </F>
      <F name="guardianName" label={t('Parent’s name')}><input name="guardianName" required maxLength={100} autoComplete="name" className={input} aria-invalid={!!fields.guardianName} /></F>
      <F name="phone" label={t('Mobile number')}><input name="phone" required inputMode="numeric" maxLength={10} pattern="[0-9]{10}" autoComplete="tel-national" placeholder="98XXXXXXXX" className={input} aria-invalid={!!fields.phone} /></F>
      <div className="sm:col-span-2"><F name="message" label={t('Anything you want to ask (optional)')}><textarea name="message" rows={3} maxLength={500} className={`${input} py-2`} /></F></div>
      {/* Bots fill every field; people never see this one. */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 opacity-0" />
      {err && <p role="alert" className="m-0 rounded-md bg-danger-soft p-3 text-danger sm:col-span-2">{err}</p>}
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button disabled={busy} className="inline-flex min-h-13 cursor-pointer items-center gap-2 rounded-md bg-brand px-6 text-[17px] font-semibold text-on-brand hover:bg-brand-hover disabled:opacity-60">
          {busy ? t('Sending…') : t('Send enquiry')} {!busy && <Icon name="arrow" size={20} />}
        </button>
        <span className="text-[14px] text-muted">{t('We use your number only to call you about admission.')}</span>
      </div>
    </form>
  );
}
