'use client';
import { useEffect } from 'react';
import { Button } from '@/components/ui';
import { useT } from '@/lib/i18n/client';

/** Print / Save as PDF. With `auto`, opens the print dialog once, then drops ?print=1 so a reload does not print again. */
export function PrintButton({ auto, path }: { auto?: boolean; path: string }) {
  const t = useT();
  useEffect(() => {
    if (!auto) return;
    history.replaceState(null, '', path);
    const t = setTimeout(() => window.print(), 300);
    return () => clearTimeout(t);
  }, [auto, path]);
  return <Button onClick={() => window.print()}>{t('Print / Save as PDF')}</Button>;
}
