'use client';

import { useEffect } from 'react';
import { Button, Card } from '@/components/ui';
import { LinkButton } from '@/lib/links';
import { useT } from '@/lib/i18n/client';

// Shown inside the admin shell when a page fails to load (API down, network gone, no access).
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useT();
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <Card className="mx-auto mt-6 flex max-w-lg flex-col gap-3">
      <h1 className="m-0 text-[22px] font-bold">{t('This page did not open')}</h1>
      <p className="m-0 text-[15px] text-muted">
        {t('Check your internet and try again. If it keeps happening, this page may not be part of your role. Nothing you saved earlier is lost.')}
      </p>
      {error.digest ? <p className="m-0 text-[13px] text-muted">{t('Code for support: {code}', { code: error.digest })}</p> : null}
      <div className="flex flex-wrap gap-3">
        <Button onClick={reset}>{t('Try again')}</Button>
        <LinkButton href="/home">{t('Go to Home')}</LinkButton>
      </div>
    </Card>
  );
}
