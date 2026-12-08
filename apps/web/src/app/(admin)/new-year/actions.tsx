'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import { useT } from '@/lib/i18n/client';
import { Banner, Button } from '@/components/ui';

function useRun() {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setError('');
    try { await fn(); router.refresh(); } catch (e) { setError(e instanceof ApiError ? e.message : t('Something went wrong. Please try again.')); } finally { setBusy(false); }
  };
  return { busy, error, run, t };
}

export function PrepareButton({ name }: { name: string }) {
  const { busy, error, run, t } = useRun();
  return (
    <div className="flex flex-col gap-2">
      {error && <Banner tone="danger">! {error}</Banner>}
      <Button type="button" className="self-start" disabled={busy} onClick={() => run(() => api('/new-year/prepare', { method: 'POST' }))}>{busy ? t('Saving…') : t('Make session {name}', { name })}</Button>
    </div>
  );
}

export function StartButton({ name, old, disabled }: { name: string; old: string; disabled: boolean }) {
  const { busy, error, run, t } = useRun();
  const router = useRouter();
  return (
    <div className="flex flex-col gap-2">
      {error && <Banner tone="danger">! {error}</Banner>}
      <Button type="button" className="self-start" disabled={busy || disabled}
        onClick={() => { if (window.confirm(t('Start {name} now? {old} will be closed and cannot be changed after this.', { name, old }))) run(async () => { const r = await api<{ placed: number }>('/new-year/start', { method: 'POST' }); router.replace(`/new-year?started=${encodeURIComponent(name)}&n=${r.placed}`); }); }}>
        {busy ? t('Saving…') : t('Start {name}', { name })}
      </Button>
    </div>
  );
}
