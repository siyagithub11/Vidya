'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { Banner, Button, Card, Chip, Field, Input } from '@/components/ui';
import { fmtDate, modeLabel, rs, toPaise } from '@/lib/money';
import { localizeMonths } from '@/lib/i18n/core';
import { useLang, useT } from '@/lib/i18n/client';
import { feeName, rich } from '../i18n';

interface Hit { id: string; name: string; admissionNo: string; cls: string | null; guardianName: string | null; guardianPhone: string | null; status: string }
interface Dues {
  student: { id: string; name: string; admissionNo: string; guardianName: string | null; guardianPhone: string | null; cls: string | null; rte: boolean; transport: boolean };
  items: { invoiceId: string; period: string; label: string; lines: { name: string; amountPaise: number }[]; totalPaise: number; paidPaise: number; balancePaise: number; dueOn: string; overdue: boolean; finePaise: number }[];
  balancePaise: number; finePaise: number; totalPaise: number; totalInWords: string; totalInWordsHi: string;
}
type Mode = 'CASH' | 'UPI' | 'CHEQUE' | 'CARD' | 'BANK_TRANSFER';
const MODES: Mode[] = ['CASH', 'UPI', 'CHEQUE', 'CARD', 'BANK_TRANSFER'];
// i18n-keys
const refLabel: Record<Mode, string> = { UPI: 'UPI reference (optional)', CHEQUE: 'Cheque number', CARD: 'Card slip number (optional)', BANK_TRANSFER: 'Bank reference (optional)', CASH: '' };

const newKey = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export function Counter({ initialStudentId, canWaive }: { initialStudentId: string | null; canWaive: boolean }) {
  const t = useT();
  const lang = useLang();
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [studentId, setStudentId] = useState<string | null>(initialStudentId);
  const [dues, setDues] = useState<Dues | null>(null);
  const [loadErr, setLoadErr] = useState('');
  const [mode, setMode] = useState<Mode>('CASH');
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [waive, setWaive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ msg: string; fields: Record<string, string> } | null>(null);
  const [done, setDone] = useState<{ paymentId: string; receiptNo: string; amountPaise: number; name: string } | null>(null);
  // One key per attempt to pay: a double click or a retry after a network error cannot charge twice.
  const key = useRef(newKey());
  const searchBox = useRef<HTMLInputElement>(null);

  // Search as you type (small pause so we do not call the server on every key).
  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) { setHits(null); return; }
    const id = setTimeout(async () => {
      try {
        const r = await api<{ items: Hit[] }>(`/students?status=ACTIVE&pageSize=10&q=${encodeURIComponent(text)}`);
        setHits(r.items);
      } catch { setHits([]); }
    }, 250);
    return () => clearTimeout(id);
  }, [q]);

  useEffect(() => {
    if (!studentId) { setDues(null); return; }
    let live = true;
    setLoadErr('');
    api<Dues>(`/fees/students/${studentId}/dues`)
      .then((d) => { if (live) { setDues(d); setAmount(d.totalPaise ? String(d.totalPaise / 100) : ''); } })
      .catch((e) => live && setLoadErr((e as Error).message));
    return () => { live = false; };
  }, [studentId]);

  const payable = dues ? dues.balancePaise + (waive ? 0 : dues.finePaise) : 0;

  function pick(id: string) {
    setStudentId(id); setQ(''); setHits(null); setDone(null); setErr(null);
    setMode('CASH'); setReference(''); setWaive(false); key.current = newKey();
  }
  function toggleWaive(v: boolean) {
    setWaive(v);
    if (dues) setAmount(String((dues.balancePaise + (v ? 0 : dues.finePaise)) / 100));
  }
  function nextStudent() {
    setStudentId(null); setDues(null); setDone(null); setErr(null);
    history.replaceState(null, '', '/fees/collect');
    setTimeout(() => searchBox.current?.focus(), 0);
  }

  async function pay(e: React.FormEvent) {
    e.preventDefault();
    if (!dues) return;
    const p = toPaise(amount);
    const fields: Record<string, string> = {};
    if (!Number.isFinite(p) || p < 100) fields.amountPaise = t('Enter the amount received, like 4500');
    else if (p > payable) fields.amountPaise = t('More than the dues of {amount}', { amount: rs(payable) });
    if (mode === 'CHEQUE' && !reference.trim()) fields.reference = t('Enter the cheque number');
    if (Object.keys(fields).length) { setErr({ msg: t('Please check the highlighted fields'), fields }); return; }
    setBusy(true); setErr(null);
    try {
      const r = await api<{ paymentId: string; receiptNo: string }>('/fees/payments', {
        body: { studentId: dues.student.id, amountPaise: p, mode, reference: reference.trim() || undefined, idempotencyKey: key.current, waiveFine: waive },
      });
      setDone({ ...r, amountPaise: p, name: dues.student.name });
      key.current = newKey();
      setDues(await api<Dues>(`/fees/students/${dues.student.id}/dues`));
    } catch (e) {
      const ae = e as ApiError;
      // A validation error means nothing was saved, so the same key is fine to reuse.
      setErr({ msg: ae.message, fields: Object.fromEntries((ae.fields ?? []).map((f) => [f.field, f.message])) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex flex-col gap-4">
        <Card className="flex flex-col gap-2">
          <Field label={t('Find student')} hint={t('Type a name, admission number or parent’s phone')}>
            <Input ref={searchBox} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('e.g. Aarav or 9810000001')} autoFocus={!initialStudentId} autoComplete="off" aria-controls="student-hits" />
          </Field>
          {hits && (
            <ul id="student-hits" className="m-0 flex list-none flex-col p-0">
              {hits.map((h) => (
                <li key={h.id}>
                  <button type="button" onClick={() => pick(h.id)} className="flex min-h-12 w-full items-center gap-3 rounded-md px-3 text-left hover:bg-sunken">
                    <span className="flex-1"><b>{h.name}</b> <span className="text-muted">· {h.cls ?? t('no class')} · {h.admissionNo}</span></span>
                    <span className="text-[14px] text-muted">{h.guardianName ?? ''} {h.guardianPhone ?? ''}</span>
                  </button>
                </li>
              ))}
              {hits.length === 0 && <li className="px-3 py-2 text-muted">{t('No active student matches “{q}”.', { q })}</li>}
            </ul>
          )}
        </Card>

        {loadErr && <Banner tone="danger">{loadErr}</Banner>}

        {dues && (
          <Card className="flex flex-col gap-4">
            <header className="flex flex-wrap items-start gap-3">
              <div className="flex-1">
                <h2 className="m-0 text-[20px]">{dues.student.name}</h2>
                <p className="m-0 text-muted">
                  {dues.student.cls ? t('Class {cls}', { cls: dues.student.cls }) : t('No class')} · {dues.student.admissionNo}
                  {dues.student.guardianName ? ` · ${dues.student.guardianName}` : ''}{dues.student.guardianPhone ? ` · ${dues.student.guardianPhone}` : ''}
                </p>
              </div>
              <span className="flex gap-1">
                {dues.student.rte && <Chip tone="info">RTE</Chip>}
                {dues.student.transport && <Chip tone="neutral">{t('Bus')}</Chip>}
              </span>
              <Link href={`/students/${dues.student.id}`} className="min-h-12 content-center text-[14px]">{t('Profile')}</Link>
            </header>

            {dues.items.length === 0 ? (
              <Banner tone="success">✓ {t('No dues. Everything up to this month is paid.')}</Banner>
            ) : (
              <div className="-mx-5 overflow-x-auto px-5">
              <table className="w-full border-collapse">
                <thead><tr><th>{t('Bill')}</th><th>{t('Due date')}</th><th className="hidden text-right sm:table-cell">{t('Bill')}</th><th className="hidden text-right sm:table-cell">{t('Paid')}</th><th className="text-right">{t('Left')}</th><th className="text-right">{t('Late fine')}</th></tr></thead>
                <tbody>
                  {dues.items.map((i) => (
                    <tr key={i.invoiceId}>
                      <td>
                        <details>
                          <summary className="cursor-pointer font-semibold whitespace-nowrap">{localizeMonths(lang, i.label)}</summary>
                          <ul className="m-0 mt-1 list-none p-0 text-[14px] text-muted">
                            {i.lines.map((l, n) => <li key={n} className="flex justify-between gap-4"><span>{feeName(lang, t, l.name)}</span><span className="tabular-nums">{rs(l.amountPaise)}</span></li>)}
                          </ul>
                        </details>
                      </td>
                      <td>{fmtDate(i.dueOn, lang)} {i.overdue && <Chip tone="danger">{t('Overdue')}</Chip>}</td>
                      <td className="hidden text-right tabular-nums sm:table-cell">{rs(i.totalPaise)}</td>
                      <td className="hidden text-right tabular-nums text-muted sm:table-cell">{i.paidPaise ? rs(i.paidPaise) : '—'}</td>
                      <td className="text-right font-semibold tabular-nums">{rs(i.balancePaise)}</td>
                      <td className={`text-right tabular-nums ${waive ? 'text-muted line-through' : ''}`}>{i.finePaise ? rs(i.finePaise) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            )}
          </Card>
        )}
      </div>

      <div className="flex flex-col gap-4">
        {done && (
          <Card className="flex flex-col gap-3 border-success">
            <p className="m-0 text-[18px] font-bold text-success">✓ {t('{amount} received', { amount: rs(done.amountPaise) })}</p>
            <p className="m-0">{rich(t('Receipt {no} for {name}.'), { no: <b>{done.receiptNo}</b>, name: done.name })}</p>
            <div className="flex flex-wrap gap-2">
              <Link href={`/fees/receipts/${done.paymentId}?print=1`} className="inline-flex min-h-12 items-center rounded-md bg-brand px-5 font-semibold text-on-brand no-underline hover:bg-brand-hover hover:text-on-brand">{t('Print receipt')}</Link>
              <Button variant="secondary" onClick={nextStudent}>{t('Next student')}</Button>
            </div>
          </Card>
        )}

        {dues && dues.items.length > 0 && (
          <Card>
            <form onSubmit={pay} className="flex flex-col gap-4" noValidate>
              <div className="flex flex-col gap-1 rounded-md bg-sunken p-4">
                <div className="flex justify-between"><span>{t('Fees due')}</span><span className="tabular-nums">{rs(dues.balancePaise)}</span></div>
                {dues.finePaise > 0 && <div className={`flex justify-between ${waive ? 'text-muted line-through' : ''}`}><span>{t('Late fine')}</span><span className="tabular-nums">{rs(dues.finePaise)}</span></div>}
                <div className="flex justify-between border-t border-border pt-2 text-[20px] font-bold"><span>{t('Total')}</span><span className="tabular-nums">{rs(payable)}</span></div>
                {!waive && <span className="text-[13px] text-muted">{lang === 'hi' ? dues.totalInWordsHi ?? dues.totalInWords : dues.totalInWords}</span>}
              </div>

              {dues.finePaise > 0 && canWaive && (
                <label className="flex min-h-12 items-center gap-3">
                  <input type="checkbox" checked={waive} onChange={(e) => toggleWaive(e.target.checked)} className="size-5" />
                  <span>{t('Waive late fine of {amount}', { amount: rs(dues.finePaise) })} <span className="block text-[13px] text-muted">{t('Saved in the audit log with your name')}</span></span>
                </label>
              )}

              <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
                <legend className="mb-1.5 text-[14px] font-semibold">{t('Paid by')}</legend>
                <div className="flex flex-wrap gap-2">
                  {MODES.map((m) => (
                    <label key={m} className={`inline-flex min-h-12 cursor-pointer items-center rounded-full px-4 text-[15px] font-semibold ${mode === m ? 'border-2 border-brand bg-brand-soft text-brand' : 'border border-border-strong bg-raised'}`}>
                      <input type="radio" name="mode" value={m} checked={mode === m} onChange={() => setMode(m)} className="sr-only" />
                      {mode === m ? '✓ ' : ''}{t(modeLabel[m])}
                    </label>
                  ))}
                </div>
              </fieldset>

              {mode !== 'CASH' && (
                <Field label={t(refLabel[mode])} error={err?.fields.reference}>
                  <Input value={reference} onChange={(e) => setReference(e.target.value)} aria-invalid={!!err?.fields.reference} maxLength={60} />
                </Field>
              )}

              <Field label={t('Amount received (₹)')} hint={t('Less than the total is fine. The oldest bills are paid first.')} error={err?.fields.amountPaise}>
                <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={!!err?.fields.amountPaise} className="text-[20px] font-bold" />
              </Field>

              {err && !Object.keys(err.fields).length && <Banner tone="danger">{err.msg}</Banner>}
              <Button type="submit" disabled={busy}>{busy ? t('Saving…') : Number.isFinite(toPaise(amount)) ? t('Take {amount}', { amount: rs(toPaise(amount)) }) : t('Take payment')}</Button>
            </form>
          </Card>
        )}

        {!dues && !done && !loadErr && (
          <Card><p className="m-0 text-muted">{studentId ? t('Loading dues…') : t('Pick a student to see what is due.')}</p></Card>
        )}
      </div>
    </div>
  );
}
