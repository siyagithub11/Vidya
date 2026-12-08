'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';
import { Button, Card } from '@/components/ui';
import { useLang, useT } from '@/lib/i18n/client';
import { locale } from '@/lib/money';
import { monthName } from './i18n';

/** "Make bills up to this month". Safe to press again: bills already made are not made twice. */
export function MakeBills({ billedThrough, month, closed }: { session: string; billedThrough: string | null; month: string; closed: boolean }) {
  const router = useRouter();
  const t = useT();
  const lang = useLang();
  const label = (m: string) => monthName(m, lang);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const done = billedThrough != null && billedThrough >= month;

  async function run() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<{ bills: number; through: string }>('/fees/bills/generate', { body: { upTo: month } });
      setMsg({ ok: true, text: r.bills ? `✓ ${t('{n} new bills made up to {month}', { n: r.bills.toLocaleString(locale(lang)), month: label(r.through) })}` : `✓ ${t('All bills were already made')}` });
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-2">
      <span className="text-[14px] text-muted">{t('Monthly bills')}</span>
      {closed ? (
        <span className="text-[15px]">{t('This session is closed.')}</span>
      ) : (
        <>
          <Button variant={done ? 'secondary' : 'primary'} onClick={run} disabled={busy}>
            {busy ? t('Making bills…') : t('Make bills up to {month}', { month: label(month) })}
          </Button>
          <span className="text-[13px] text-muted">{done ? t('Done for this month. Pressing again only adds bills for new students.') : t('Bills for every student, from the start of the session.')}</span>
        </>
      )}
      {msg && <span role="status" className={`text-[14px] font-semibold ${msg.ok ? 'text-success' : 'text-danger'}`}>{msg.text}</span>}
    </Card>
  );
}
