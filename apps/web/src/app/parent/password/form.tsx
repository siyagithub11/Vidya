'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import { useT } from '@/lib/i18n/client';
import { Banner, Button, Card, Field, Input } from '@/components/ui';

/** Change password. Parent app by default; staff use path="/auth/password". */
export function PasswordForm({ first, path = '/parent/password', after = '/parent' }: { first: boolean; path?: string; after?: string | null }) {
  const t = useT();
  const router = useRouter();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setFieldErr({});
    if (next !== again) { setFieldErr({ again: t('The two passwords are not the same.') }); return; }
    setBusy(true);
    try {
      await api(path, { body: { current, next } });
      if (after) { router.replace(after); router.refresh(); }
      else { setDone(true); setCurrent(''); setNext(''); setAgain(''); }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFieldErr(Object.fromEntries(err.fields.map((f) => [f.field, f.message])));
      } else setError(t('Could not reach the server. Check your internet and try again.'));
    } finally { setBusy(false); }
  }

  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-4">
        {done && <Banner tone="success">✓ {t('Password changed. Use the new one next time you log in.')}</Banner>}
        {error && <Banner tone="danger">! {error}</Banner>}
        <Field label={first ? t('Password from the school') : t('Current password')} error={fieldErr.current}>
          <Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
        </Field>
        <Field label={t('New password')} hint={t('At least 8 characters.')} error={fieldErr.next}>
          <Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required minLength={8} />
        </Field>
        <Field label={t('New password again')} error={fieldErr.again}>
          <Input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} required />
        </Field>
        <Button type="submit" disabled={busy}>{busy ? t('Saving…') : t('Save password')}</Button>
      </form>
    </Card>
  );
}
