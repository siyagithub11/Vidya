'use client';
import { useT } from '@/lib/i18n/client';
import { Button } from './ui';

export function PrintButton() {
  const t = useT();
  return <Button type="button" variant="secondary" onClick={() => window.print()} className="print:hidden">{t('Print / Save as PDF')}</Button>;
}
