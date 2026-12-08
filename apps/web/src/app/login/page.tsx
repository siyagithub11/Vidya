'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import { useLang, useT } from '@/lib/i18n/client';
import { LangSwitch } from '@/components/lang-switch';
import { Banner, Button, Field, Input } from '@/components/ui';

export default function LoginPage() {
  const router = useRouter();
  const t = useT();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  // The language the login page is in becomes this person's saved choice: log in in Hindi, stay in Hindi.
  const lang = useLang();
  const [error, setError] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFieldErr({});
    try {
      await api('/auth/login', { body: { phone, password, lang } });
      router.replace('/home');
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFieldErr(Object.fromEntries(err.fields.map((f) => [f.field, f.message])));
      } else setError(t('Could not reach the server. Check your internet and try again.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={submit} className="flex w-full max-w-[400px] flex-col gap-5 rounded-lg border border-border bg-raised p-8 shadow-card">
        <div className="flex items-start gap-3">
          <div className="flex-1">
            <div className="font-display text-[32px] leading-10 font-bold text-brand">Vidya</div>
            <p className="m-0 text-muted">{t('Log in to your school')}</p>
          </div>
          <LangSwitch local />
        </div>
        {error && <Banner tone="danger">! {error}</Banner>}
        <Field label={t('Mobile number')} error={fieldErr.phone}>
          <Input
            inputMode="numeric"
            autoComplete="tel-national"
            placeholder="98100 00001"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            aria-invalid={!!fieldErr.phone}
            required
          />
        </Field>
        <Field label={t('Password')} error={fieldErr.password}>
          <Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </Field>
        <Button type="submit" disabled={busy}>{busy ? t('Logging in…') : t('Log in')}</Button>
        <p className="m-0 text-[13px] text-muted">{t('Forgot password? Ask the school owner or office to reset it from Staff & roles. OTP login comes once SMS approval is done.')}</p>
        <Link href="/parent/login" className="text-[14px]">{t('Parent? Log in here →')}</Link>
      </form>
    </main>
  );
}
