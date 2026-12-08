import { redirect } from 'next/navigation';
import { parentApi, type ParentMe } from '@/lib/parent-api';
import { getLang } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n/core';
import { ReceiptView, type Receipt } from '@/components/receipt-view';
import { PrintButton } from '@/components/print-button';
import { TopBar } from '../../top-bar';

export default async function ParentReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, lang] = await Promise.all([params, getLang()]);
  const t = makeT(lang);
  const [me, r] = await Promise.all([parentApi<ParentMe>('/me'), parentApi<Receipt & { studentId: string }>(`/receipts/${id}`)]);
  if (me.parent.mustChange) redirect('/parent/password');
  const child = me.children.find((c) => c.id === r.studentId);
  return (
    <>
      <TopBar school={me.school.name} back={child ? `/parent/child/${child.id}` : '/parent'} backLabel={child ? child.name.split(' ')[0] : t('Home')} />
      <main className="flex flex-col gap-4 p-4 print:p-0">
        <div className="flex justify-end print:hidden"><PrintButton /></div>
        <ReceiptView r={r} lang={lang} />
      </main>
    </>
  );
}
