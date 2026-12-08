'use client';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { Banner, Button, Card, Field, Input, Select } from '@/components/ui';
import { rs, toPaise } from '@/lib/money';
import { useLang, useT } from '@/lib/i18n/client';
import type { T } from '@/lib/i18n/core';
import { feeName, monthName, rich } from '../i18n';

type Freq = 'MONTHLY' | 'QUARTERLY' | 'ANNUAL' | 'ONE_TIME';
export interface Structure {
  session: { id: string; name: string; status: 'OPEN' | 'CLOSED'; billedThrough: string | null };
  grades: string[];
  heads: { id: string; name: string; frequency: Freq; transportOnly: boolean; isTuition: boolean; amounts: Record<string, number> }[];
  settings: { dueDay: number; lateFinePerWeekPaise: number; lateFineMaxPaise: number; siblingDiscountPct: number };
}

// i18n-keys
const freqLabel: Record<Freq, string> = { MONTHLY: 'Every month', QUARTERLY: 'Every 3 months', ANNUAL: 'Once a year', ONE_TIME: 'At admission' };

const gradeLabel = (g: string, t: T) => (/^\d+$/.test(g) ? t('Class {cls}', { cls: g }) : g);
const rupees = (p: number) => (p ? String(p / 100) : '');

export function StructureEditor({ initial, canEdit }: { initial: Structure; canEdit: boolean }) {
  const router = useRouter();
  const t = useT();
  const lang = useLang();
  const [s, setS] = useState(initial);
  // What is typed in each cell, by head id then grade, in rupees.
  const start = useMemo(() => Object.fromEntries(initial.heads.map((h) => [h.id, Object.fromEntries(initial.grades.map((g) => [g, rupees(h.amounts[g])]))])), [initial]);
  const [cells, setCells] = useState<Record<string, Record<string, string>>>(start);
  const [bad, setBad] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const changed = s.heads.filter((h) => s.grades.some((g) => (cells[h.id]?.[g] ?? '') !== rupees(h.amounts[g])));

  function setCell(head: string, grade: string, v: string) {
    setCells((c) => ({ ...c, [head]: { ...c[head], [grade]: v } }));
  }
  function fillRow(head: string, from: string) {
    const v = cells[head][from];
    setCells((c) => ({ ...c, [head]: Object.fromEntries(s.grades.map((g) => [g, v])) }));
  }

  async function saveAmounts() {
    const wrong = new Set<string>();
    const plan: { id: string; name: string; amounts: Record<string, number> }[] = [];
    for (const h of changed) {
      const amounts: Record<string, number> = {};
      for (const g of s.grades) {
        const typed = (cells[h.id][g] ?? '').trim();
        const p = typed === '' ? 0 : toPaise(typed);
        if (!Number.isFinite(p)) wrong.add(`${h.id}:${g}`);
        else amounts[g] = p;
      }
      plan.push({ id: h.id, name: h.name, amounts });
    }
    setBad(wrong);
    if (wrong.size) { setMsg({ ok: false, text: t('Some amounts are not numbers. They are marked in red.') }); return; }
    setBusy(true); setMsg(null);
    try {
      for (const p of plan) await api(`/fees/heads/${p.id}/amounts`, { method: 'PUT', body: { amounts: p.amounts } });
      setS((x) => ({ ...x, heads: x.heads.map((h) => (plan.find((p) => p.id === h.id) ? { ...h, amounts: { ...h.amounts, ...plan.find((p) => p.id === h.id)!.amounts } } : h)) }));
      setMsg({ ok: true, text: `✓ ${t(plan.length === 1 ? 'Saved {n} fee. New bills will use these amounts.' : 'Saved {n} fees. New bills will use these amounts.', { n: plan.length })}` });
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function removeHead(id: string, name: string) {
    if (!confirm(t('Stop charging “{name}”? Bills already made keep it. New bills will not have it.', { name: feeName(lang, t, name) }))) return;
    try {
      await api(`/fees/heads/${id}`, { method: 'PATCH', body: { active: false } });
      setS((x) => ({ ...x, heads: x.heads.filter((h) => h.id !== id) }));
      setMsg({ ok: true, text: `✓ ${t('“{name}” removed from new bills', { name: feeName(lang, t, name) })}` });
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  }

  return (
    <>
      {s.session.billedThrough && (
        <Banner tone="info">
          {t('Bills are already made up to {month}.', { month: monthName(s.session.billedThrough, lang) })}
          {' '}{rich(t('A change here is used for {only}; bills already made do not change.'), { only: <b>{t('new bills only')}</b> })}
        </Banner>
      )}
      {!canEdit && <Banner tone="info">{t('Only the owner or office can change fees.')}</Banner>}

      <section className="overflow-x-auto rounded-lg border border-border bg-raised">
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 shadow-[inset_-1px_0_0_var(--border)]">{t('Fee')}</th>
              {s.grades.map((g) => <th key={g} className="text-right whitespace-nowrap">{gradeLabel(g, t)}</th>)}
            </tr>
          </thead>
          <tbody>
            {s.heads.map((h) => (
              <tr key={h.id}>
                <td className="sticky left-0 z-10 min-w-[200px] bg-raised shadow-[inset_-1px_0_0_var(--border)]">
                  <b>{feeName(lang, t, h.name)}</b>
                  <div className="text-[13px] text-muted">{t(freqLabel[h.frequency])}{h.transportOnly ? ` · ${t('bus students')}` : ''}{h.isTuition ? ` · ${t('tuition')}` : ''}</div>
                  {canEdit && (
                    <div className="flex gap-1">
                      <button type="button" onClick={() => fillRow(h.id, s.grades[0])} className="min-h-12 pr-2 text-[13px] font-semibold text-brand" title={t('Copy the {cls} amount to every class', { cls: gradeLabel(s.grades[0], t) })}>{t('Same for all')}</button>
                      <button type="button" onClick={() => removeHead(h.id, h.name)} className="min-h-12 px-2 text-[13px] font-semibold text-danger">{t('Remove')}</button>
                    </div>
                  )}
                </td>
                {s.grades.map((g) => (
                  <td key={g} className="min-w-[124px] text-right">
                    {canEdit ? (
                      <input
                        value={cells[h.id]?.[g] ?? ''}
                        onChange={(e) => setCell(h.id, g, e.target.value)}
                        inputMode="decimal"
                        placeholder="0"
                        aria-label={t('{fee}, {cls}, rupees', { fee: feeName(lang, t, h.name), cls: gradeLabel(g, t) })}
                        aria-invalid={bad.has(`${h.id}:${g}`)}
                        className="min-h-12 w-24 rounded-md border border-border-strong bg-raised px-2 text-right text-[15px] tabular-nums aria-[invalid=true]:border-danger"
                      />
                    ) : (
                      <span className="tabular-nums">{h.amounts[g] ? rs(h.amounts[g]) : '—'}</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {canEdit && (
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={saveAmounts} disabled={busy || !changed.length}>{busy ? t('Saving…') : changed.length ? t('Save changes ({n})', { n: changed.length }) : t('No changes')}</Button>
          {changed.length > 0 && <Button variant="ghost" onClick={() => { setCells(Object.fromEntries(s.heads.map((h) => [h.id, Object.fromEntries(s.grades.map((g) => [g, rupees(h.amounts[g])]))]))); setBad(new Set()); }}>{t('Undo changes')}</Button>}
          {msg && <span role="status" className={`font-semibold ${msg.ok ? 'text-success' : 'text-danger'}`}>{msg.text}</span>}
        </div>
      )}

      {canEdit && (
        <div className="grid gap-5 lg:grid-cols-2">
          <AddHead onAdded={(h) => { setS((x) => ({ ...x, heads: [...x.heads, h] })); setCells((c) => ({ ...c, [h.id]: Object.fromEntries(s.grades.map((g) => [g, ''])) })); router.refresh(); }} grades={s.grades} />
          <Rules initial={s.settings} />
        </div>
      )}
      {!canEdit && (
        <Card>
          <p className="m-0">{rich(t('Due on day {day} of the month · late fine {fine} a week, up to {max} per bill · sibling discount {pct} on tuition.'), { day: <b>{s.settings.dueDay}</b>, fine: <b>{rs(s.settings.lateFinePerWeekPaise)}</b>, max: <b>{rs(s.settings.lateFineMaxPaise)}</b>, pct: <b>{s.settings.siblingDiscountPct}%</b> })}</p>
        </Card>
      )}
    </>
  );
}

function AddHead({ onAdded, grades }: { onAdded: (h: Structure['heads'][number]) => void; grades: string[] }) {
  const t = useT();
  const [name, setName] = useState('');
  const [frequency, setFrequency] = useState<Freq>('MONTHLY');
  const [transportOnly, setTransportOnly] = useState(false);
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr({});
    try {
      const h = await api<{ id: string; name: string; frequency: Freq; transportOnly: boolean; isTuition: boolean }>('/fees/heads', { body: { name, frequency, transportOnly, isTuition: false } });
      onAdded({ ...h, amounts: Object.fromEntries(grades.map((g) => [g, 0])) });
      setName(''); setTransportOnly(false);
    } catch (e) {
      const ae = e as ApiError;
      setErr(ae.fields?.length ? Object.fromEntries(ae.fields.map((f) => [f.field, f.message])) : { name: ae.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <form onSubmit={add} className="flex flex-col gap-4">
        <h2 className="m-0 font-display text-[21px] font-semibold">{t('Add a fee')}</h2>
        <Field label={t('Name')} hint={t('e.g. Computer fee, Smart class')} error={err.name}>
          <Input value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!err.name} maxLength={60} />
        </Field>
        <Field label={t('How often')} error={err.frequency}>
          <Select value={frequency} onChange={(e) => setFrequency(e.target.value as Freq)}>
            {(Object.keys(freqLabel) as Freq[]).map((f) => <option key={f} value={f}>{t(freqLabel[f])}</option>)}
          </Select>
        </Field>
        <label className="flex min-h-12 items-center gap-3">
          <input type="checkbox" checked={transportOnly} onChange={(e) => setTransportOnly(e.target.checked)} className="size-5" />
          {t('Only for students who take the school bus')}
        </label>
        <Button type="submit" variant="secondary" disabled={busy}>{busy ? t('Adding…') : t('Add fee')}</Button>
        <span className="text-[13px] text-muted">{t('Then type its amount for each class in the table above and save.')}</span>
      </form>
    </Card>
  );
}

function Rules({ initial }: { initial: Structure['settings'] }) {
  const t = useT();
  const [v, setV] = useState({
    dueDay: String(initial.dueDay),
    fine: rupees(initial.lateFinePerWeekPaise),
    max: rupees(initial.lateFineMaxPaise),
    sib: String(initial.siblingDiscountPct),
  });
  const [err, setErr] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      dueDay: Number(v.dueDay),
      lateFinePerWeekPaise: v.fine.trim() ? toPaise(v.fine) : 0,
      lateFineMaxPaise: v.max.trim() ? toPaise(v.max) : 0,
      siblingDiscountPct: Number(v.sib || 0),
    };
    const local: Record<string, string> = {};
    if (!Number.isInteger(body.dueDay) || body.dueDay < 1 || body.dueDay > 28) local.dueDay = t('Pick a day from 1 to 28');
    if (!Number.isFinite(body.lateFinePerWeekPaise)) local.lateFinePerWeekPaise = t('Enter rupees, like 50');
    if (!Number.isFinite(body.lateFineMaxPaise)) local.lateFineMaxPaise = t('Enter rupees, like 500');
    if (!Number.isInteger(body.siblingDiscountPct) || body.siblingDiscountPct < 0 || body.siblingDiscountPct > 100) local.siblingDiscountPct = t('A whole number from 0 to 100');
    setErr(local); setMsg(null);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      await api('/fees/settings', { method: 'PUT', body });
      setMsg({ ok: true, text: `✓ ${t('Saved')}` });
    } catch (e) {
      const ae = e as ApiError;
      setErr(Object.fromEntries((ae.fields ?? []).map((f) => [f.field, f.message])));
      setMsg({ ok: false, text: ae.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <form onSubmit={save} className="flex flex-col gap-4" noValidate>
        <h2 className="m-0 font-display text-[21px] font-semibold">{t('Due date, late fine, discount')}</h2>
        <Field label={t('Fees due on day')} hint={t('Day of each month, 1 to 28. For bills made from now on.')} error={err.dueDay}>
          <Input inputMode="numeric" value={v.dueDay} onChange={(e) => setV({ ...v, dueDay: e.target.value })} aria-invalid={!!err.dueDay} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('Late fine a week (₹)')} hint={t('0 = no late fine')} error={err.lateFinePerWeekPaise}>
            <Input inputMode="decimal" value={v.fine} onChange={(e) => setV({ ...v, fine: e.target.value })} aria-invalid={!!err.lateFinePerWeekPaise} />
          </Field>
          <Field label={t('Most fine per bill (₹)')} hint={t('0 = no limit')} error={err.lateFineMaxPaise}>
            <Input inputMode="decimal" value={v.max} onChange={(e) => setV({ ...v, max: e.target.value })} aria-invalid={!!err.lateFineMaxPaise} />
          </Field>
        </div>
        <Field label={t('Sibling discount on tuition (%)')} hint={t('For a child whose brother or sister also studies here (same parent phone)')} error={err.siblingDiscountPct}>
          <Input inputMode="numeric" value={v.sib} onChange={(e) => setV({ ...v, sib: e.target.value })} aria-invalid={!!err.siblingDiscountPct} />
        </Field>
        <div className="flex items-center gap-3">
          <Button type="submit" variant="secondary" disabled={busy}>{busy ? t('Saving…') : t('Save rules')}</Button>
          {msg && <span role="status" className={`font-semibold ${msg.ok ? 'text-success' : 'text-danger'}`}>{msg.text}</span>}
        </div>
      </form>
    </Card>
  );
}
