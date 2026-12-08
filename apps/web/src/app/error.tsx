'use client';

import { useEffect } from 'react';
import { useT } from '@/lib/i18n/client';

// Catches errors the admin shell itself cannot (e.g. the API is down, so the menu and
// the logged-in user cannot load). Errors inside a page use (admin)/error.tsx instead.
export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useT();
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-3 px-4">
      <h1 className="m-0 text-[24px] font-bold">{t('Vidya did not open')}</h1>
      <p className="m-0 text-[15px] text-muted">
        {t('Check your internet and try again. If you run Vidya on this computer, make sure the API is running (pnpm dev). Nothing you saved is lost.')}
      </p>
      {error.digest ? <p className="m-0 text-[13px] text-muted">{t('Code for support: {code}', { code: error.digest })}</p> : null}
      <div className="flex flex-wrap gap-3">
        <button
          onClick={reset}
          className="min-h-12 rounded-md bg-brand px-5 text-[16px] font-semibold text-on-brand"
        >
          {t('Try again')}
        </button>
        <a href="/login" className="inline-flex min-h-12 items-center rounded-md border border-border-strong px-5 text-[16px] font-semibold text-brand">
          {t('Log in again')}
        </a>
      </div>
    </main>
  );
}
