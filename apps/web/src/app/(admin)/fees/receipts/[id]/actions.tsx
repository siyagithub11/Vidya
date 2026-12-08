'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { Banner, Button, Field, Input } from '@/components/ui';
import { useT } from '@/lib/i18n/client';

export function ReceiptActions({ id, receiptNo, voided, canVoid, autoPrint }: { id: string; receiptNo: string; voided: boolean; canVoid: boolean; autoPrint: boolean }) {
  const router = useRouter();
  const t = useT();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  // Coming straight from the counter: open the print dialog once, then drop ?print=1 so a reload does not print again.
  useEffect(() => {
    if (!autoPrint) return;
    history.replaceState(null, '', `/fees/receipts/${id}`);
    const timer = setTimeout(() => window.print(), 300);
    return () => clearTimeout(timer);
  }, [autoPrint, id]);

  async function cancel(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      await api(`/fees/payments/${id}/void`, { body: { reason } });
      setOpen(false);
      router.refresh();
    } catch (e) {
      const ae = e as ApiError;
      setErr(ae.fields?.[0]?.message ?? ae.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-3">
      <div className="flex gap-2">
        {canVoid && !voided && !open && <Button variant="danger" onClick={() => setOpen(true)}>{t('Cancel receipt')}</Button>}
        <Button onClick={() => window.print()}>{t('Print / Save as PDF')}</Button>
      </div>
      {open && (
        <form onSubmit={cancel} className="flex w-[420px] max-w-full flex-col gap-3 rounded-lg border border-danger bg-raised p-4">
          <Banner tone="warning">{t('Cancelling {no} puts these fees back as due. The receipt stays on record, marked cancelled.', { no: receiptNo })}</Banner>
          <Field label={t('Why cancel?')} hint={t('e.g. wrong student, cheque bounced')} error={err}>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={!!err} autoFocus maxLength={300} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{t('Keep it')}</Button>
            <Button type="submit" variant="danger" disabled={busy}>{busy ? t('Cancelling…') : t('Cancel receipt')}</Button>
          </div>
        </form>
      )}
    </div>
  );
}
