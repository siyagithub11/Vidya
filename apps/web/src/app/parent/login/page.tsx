'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import { useLang, useT } from '@/lib/i18n/client';
import { LangSwitch } from '@/components/lang-switch';
import { Banner, Button, Field, Input } from '@/components/ui';

export default function ParentLoginPage() {
  const router = useRouter();
  const t = useT();
  const lang = useLang();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setFieldErr({});
    try {
      const r = await api<{ mustChange: boolean }>('/parent/login', { body: { phone, password, lang } });
      router.replace(r.mustChange ? '/parent/password' : '/parent');
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFieldErr(Object.fromEntries(err.fields.map((f) => [f.field, f.message])));
      } else setError(t('Could not reach the server. Check your internet and try again.'));
    } finally { setBusy(false); }
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={submit} className="flex w-full max-w-[400px] flex-col gap-5 rounded-lg border border-border bg-raised p-6 shadow-card sm:p-8">
        <div className="flex items-start gap-3">
          <div className="flex-1">
            <div className="font-display text-[32px] leading-10 font-bold text-brand">Vidya</div>
            <p className="m-0 font-semibold">{t('Parent login')}</p>
            <p className="m-0 text-[14px] text-muted">{t('See your child’s attendance, fees and receipts.')}</p>
          </div>
          <LangSwitch local />
        </div>
        {error && <Banner tone="danger">! {error}</Banner>}
        <Field label={t('Mobile number given to the school')} error={fieldErr.phone}>
          <Input inputMode="numeric" autoComplete="tel-national" placeholder="98100 00001" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!!fieldErr.phone} required />
        </Field>
        <Field label={t('Password')} hint={t('First time? Use the password on the slip from the school.')} error={fieldErr.password}>
          <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        <Button type="submit" disabled={busy}>{busy ? t('Logging in…') : t('Log in')}</Button>
        <p className="m-0 text-[13px] text-muted">{t('No password, or forgot it? Ask the school office for a new one.')}</p>
        <Link href="/login" className="text-[14px]">{t('School staff? Log in here →')}</Link>
      </form>
    </main>
  );
}
