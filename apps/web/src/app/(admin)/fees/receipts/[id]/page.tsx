import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import type { Me } from '@/lib/types';
import { getLang } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n/core';
import { ReceiptView, type Receipt } from '@/components/receipt-view';
import { ReceiptActions } from './actions';


export default async function ReceiptPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ print?: string }> }) {
  const [{ id }, sp, lang] = await Promise.all([params, searchParams, getLang()]);
  const t = makeT(lang);
  const [r, me] = await Promise.all([serverApi<Receipt>(`/fees/payments/${id}`), serverApi<Me>('/auth/me')]);

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Link href="/fees?tab=daybook" className="min-h-12 content-center">{t('← Day book')}</Link>
        <span className="flex-1" />
        <ReceiptActions id={r.id} receiptNo={r.receiptNo} voided={!!r.voidedAt} canVoid={me.user.role === 'OWNER'} autoPrint={sp.print === '1' && !r.voidedAt} />
      </div>

      <ReceiptView r={r} lang={lang} />
    </>
  );
}
