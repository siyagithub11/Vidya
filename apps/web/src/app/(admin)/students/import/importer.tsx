'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { Banner, Button, Card, Chip, PageHead, Select } from '@/components/ui';
import { useLang, useT } from '@/lib/i18n/client';
import { locale } from '@/lib/money';
import type { T } from '@/lib/i18n/core';

// ───────────── Columns Vidya understands ─────────────

type FieldKey = 'admissionNo' | 'name' | 'class' | 'section' | 'dob' | 'gender' | 'guardianName' | 'guardianPhone' | 'address' | 'rte' | 'transport';

// Labels are shown with t(f.label); `words` match Excel headings and stay English.
const FIELDS: { key: FieldKey; label: string; required?: boolean; words: string[] }[] = [
  { key: 'name', label: 'Student name', required: true, words: ['student name', 'name of student', 'name', 'student', 'naam'] },
  { key: 'class', label: 'Class', required: true, words: ['class', 'class section', 'class & section', 'std', 'standard', 'grade', 'kaksha'] },
  { key: 'section', label: 'Section (if in its own column)', words: ['section', 'sec', 'div', 'division'] },
  { key: 'admissionNo', label: 'Admission number', words: ['admission no', 'admission number', 'adm no', 'adm', 'sr no', 'scholar no', 'enrollment no', 'reg no', 'registration no'] },
  { key: 'dob', label: 'Date of birth', required: true, words: ['dob', 'date of birth', 'birth date', 'd o b', 'janm tithi'] },
  { key: 'gender', label: 'Gender', words: ['gender', 'sex', 'boy girl'] },
  { key: 'guardianPhone', label: 'Parent phone (gets messages)', required: true, words: ['parent mobile', 'father mobile', 'mother mobile', 'guardian mobile', 'mobile', 'phone', 'contact', 'whatsapp', 'mobile no', 'phone no'] },
  { key: 'guardianName', label: 'Parent / guardian name', words: ['father name', 'father s name', 'fathers name', 'guardian name', 'parent name', 'mother name', 'father', 'guardian', 'parent'] },
  { key: 'address', label: 'Address', words: ['address', 'residence', 'pata'] },
  { key: 'rte', label: 'RTE seat (yes/no)', words: ['rte', 'rte student', 'quota', 'rte seat'] },
  { key: 'transport', label: 'Uses school bus (yes/no)', words: ['transport', 'bus', 'school bus', 'van', 'bus user', 'conveyance'] },
];
const SKIP = '';

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Guess which Vidya field each column is. Exact word first, then "contains". Each field used once. */
function autoMatch(headers: string[]): string[] {
  const out = headers.map(() => SKIP);
  const used = new Set<string>();
  for (const pass of ['exact', 'contains'] as const) {
    headers.forEach((h, i) => {
      if (out[i]) return;
      const n = norm(h);
      // Phone words win over name words: "Father Mobile" is a phone column.
      const isPhone = /\b(mobile|phone|contact|whatsapp)\b/.test(n);
      for (const f of FIELDS) {
        if (used.has(f.key)) continue;
        if (isPhone && f.key !== 'guardianPhone') continue;
        const hit = f.words.some((w) => (pass === 'exact' ? n === w : n.includes(w)));
        if (hit) {
          out[i] = f.key;
          used.add(f.key);
          break;
        }
      }
    });
  }
  return out;
}

// ───────────── Reading files ─────────────

type Cell = string | number | boolean | Date | null;

function cellText(c: Cell): string {
  if (c == null) return '';
  if (c instanceof Date) {
    const p = (n: number) => String(n).padStart(2, '0');
    return `${c.getFullYear()}-${p(c.getMonth() + 1)}-${p(c.getDate())}`;
  }
  return String(c).trim();
}

/** Small CSV reader: commas or semicolons, quoted fields, "" inside quotes. */
function parseCsv(text: string): string[][] {
  const delim = (text.split('\n')[0].match(/;/g)?.length ?? 0) > (text.split('\n')[0].match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cur); rows.push(row); row = []; cur = '';
    } else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

async function readFile(file: File, t: T): Promise<string[][]> {
  if (/\.csv$/i.test(file.name)) return parseCsv((await file.text()).replace(/^﻿/, ''));
  if (!/\.xlsx$/i.test(file.name)) throw new Error(t('Please choose an .xlsx or .csv file. Old .xls files: open in Excel and “Save as” .xlsx first.'));
  const { readSheet } = await import('read-excel-file/browser');
  const data = (await readSheet(file)) as Cell[][];
  return data.map((r) => r.map(cellText));
}

function toCsv(rows: string[][]): string {
  return '﻿' + rows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\r\n');
}

function download(name: string, csv: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ───────────── The screen ─────────────

interface Problem { row: number; name: string; cls: string; issues: string[] }
interface CheckRes { total: number; ready: number; needFix: number; siblingFamilies: number; problems: Problem[] }
interface DoneRes { batchId: string; imported: number; needFix: number; problems: Problem[] }
interface Batch { id: string; fileName: string; rows: number; imported: number; createdAt: string; undoneAt: string | null; canUndo: boolean; actor: { name: string } }

// i18n-keys
const STEPS = ['Choose file', 'Match columns', 'Check', 'Done'];

export function Importer() {
  const t = useT();
  const lang = useLang();
  const [step, setStep] = useState(0);
  const [fileName, setFileName] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [body, setBody] = useState<string[][]>([]);
  const [map, setMap] = useState<string[]>([]);
  const [check, setCheck] = useState<CheckRes | null>(null);
  const [done, setDone] = useState<DoneRes | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [batches, setBatches] = useState<Batch[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const nf = new Intl.NumberFormat('en-IN');

  const loadBatches = () => api<Batch[]>('/students/imports').then(setBatches).catch(() => {});
  useEffect(() => { loadBatches(); }, []);

  async function pick(file: File | undefined) {
    if (!file) return;
    setErr(null);
    setBusy(true);
    try {
      const all = (await readFile(file, t)).filter((r) => r.some((c) => c !== ''));
      if (all.length < 2) throw new Error(t('This file has no student rows under the heading row.'));
      const width = Math.max(...all.map((r) => r.length));
      const head = Array.from({ length: width }, (_, i) => all[0][i] || t('Column {n}', { n: i + 1 }));
      setFileName(file.name);
      setHeaders(head);
      setBody(all.slice(1).map((r) => Array.from({ length: width }, (_, i) => r[i] ?? '')));
      setMap(autoMatch(head));
      setCheck(null);
      setDone(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : t('Could not read this file'));
    } finally {
      setBusy(false);
    }
  }

  const missing = FIELDS.filter((f) => f.required && !map.includes(f.key));
  const rows = () =>
    body.map((r) => {
      const o: Record<string, string> = {};
      map.forEach((k, i) => { if (k && r[i]) o[k] = r[i]; });
      return o;
    });

  async function runCheck() {
    setBusy(true);
    setErr(null);
    try {
      setCheck(await api<CheckRes>('/students/import/check', { body: { fileName, rows: rows() } }));
      setStep(2);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t('Could not check the file. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  async function runImport() {
    setBusy(true);
    setErr(null);
    try {
      setDone(await api<DoneRes>('/students/import', { body: { fileName, rows: rows() } }));
      setStep(3);
      loadBatches();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t('Could not import. Nothing was saved. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  async function undo(b: Batch) {
    if (!window.confirm(t('Remove all {n} students imported from “{file}”? This cannot be reversed.', { n: b.imported, file: b.fileName }))) return;
    setErr(null);
    try {
      const r = await api<{ removed: number }>(`/students/imports/${b.id}/undo`, { method: 'POST' });
      window.alert(t('{n} students removed.', { n: r.removed }));
      loadBatches();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t('Could not undo. Try again.'));
    }
  }

  /** The rows that need a fix, exactly as they were in the file, with a "Problem" column added. */
  function downloadProblems(problems: Problem[]) {
    const byRow = new Map(problems.map((p) => [p.row, p.issues.join('; ')]));
    const out = [[...headers, t('Problem')], ...body.flatMap((r, i) => (byRow.has(i + 2) ? [[...r, byRow.get(i + 2)!]] : []))];
    download(fileName.replace(/\.(xlsx|csv)$/i, '') + '-to-fix.csv', toCsv(out));
  }

  function blankSheet() {
    download('vidya-students-blank.csv', toCsv([
      ['Admission No', 'Student Name', 'Class', 'Section', 'Date of Birth', 'Gender', 'Father Name', 'Parent Mobile', 'Address', 'RTE', 'Bus'],
      ['1001', 'Aarav Sharma', '8', 'B', '15/03/2012', 'M', 'Ramesh Sharma', '9810000001', 'Gomti Nagar, Lucknow', 'No', 'Yes'],
    ]));
  }

  const example = (i: number) => body.find((r) => r[i])?.[i] ?? '';

  return (
    <>
      <Link href="/students" className="min-h-12 content-center self-start">← {t('Students')}</Link>
      <PageHead title={t('Import students from Excel')} />
      <ol className="m-0 flex list-none flex-wrap gap-2 p-0" aria-label={t('Steps')}>
        {STEPS.map((l, i) => {
          const d = i < step, on = i === step;
          return (
            <li key={l} aria-current={on ? 'step' : undefined} className={`flex min-h-12 items-center gap-2 rounded-full pr-4 pl-2 font-semibold ${on ? 'bg-brand-soft text-brand' : 'border border-border bg-raised text-muted'}`}>
              <span className={`flex size-7 items-center justify-center rounded-full text-[14px] ${d ? 'bg-success text-on-brand' : on ? 'bg-brand text-on-brand' : 'border-2 border-border-strong'}`}>{d ? '✓' : i + 1}</span>
              {t(l)}
            </li>
          );
        })}
      </ol>
      {err && <Banner tone="danger">! {err}</Banner>}

      {step === 0 && (
        <>
          <Card className="flex flex-col gap-4">
            <h2 className="m-0 font-display text-[21px] font-semibold">{t('1. Choose your file')}</h2>
            <button
              type="button"
              onClick={() => input.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files[0]); }}
              className={`flex min-h-40 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed px-4 text-center ${drag ? 'border-brand bg-brand-soft' : 'border-border-strong bg-surface'}`}
            >
              <span className="text-[17px] font-semibold">{busy ? t('Reading…') : t('Drop your Excel or CSV file here, or click to choose')}</span>
              <span className="text-[14px] text-muted">{t('One row per student. Any column order is fine. You match columns in the next step.')}</span>
            </button>
            <input ref={input} type="file" accept=".xlsx,.csv" className="hidden" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
            {fileName && (
              <div className="flex flex-wrap items-center gap-3">
                <b>{fileName}</b>
                <Chip tone="success">✓ {t('Read · {rows} rows · {cols} columns', { rows: nf.format(body.length), cols: headers.length })}</Chip>
              </div>
            )}
            <p className="m-0 text-[14px] text-muted">
              {t('No sheet yet?')} <button type="button" onClick={blankSheet} className="min-h-12 font-semibold text-brand underline">{t('Download our blank sheet')}</button> {t('with the columns we need.')}
            </p>
            <div className="flex justify-end">
              <Button disabled={!fileName || busy} onClick={() => setStep(1)}>{t('Next: match columns')}</Button>
            </div>
          </Card>

          {batches.length > 0 && (
            <Card>
              <h2 className="m-0 mb-2 font-display text-[21px] font-semibold">{t('Earlier imports')}</h2>
              <p className="m-0 mb-2 text-[14px] text-muted">{t('An import can be undone for 7 days, as long as no fee was billed for those students.')}</p>
              <table className="w-full border-collapse">
                <thead><tr><th>{t('File')}</th><th>{t('When')}</th><th>{t('By')}</th><th>{t('Students')}</th><th></th></tr></thead>
                <tbody>
                  {batches.map((b) => (
                    <tr key={b.id}>
                      <td className="font-semibold">{b.fileName}</td>
                      <td className="text-muted">{new Date(b.createdAt).toLocaleString(locale(lang), { dateStyle: 'medium', timeStyle: 'short' })}</td>
                      <td>{b.actor.name}</td>
                      <td>{t('{a} of {b}', { a: nf.format(b.imported), b: nf.format(b.rows) })}</td>
                      <td className="text-right">
                        {b.undoneAt ? <Chip>{t('Undone')}</Chip> : b.canUndo ? <Button variant="danger" onClick={() => undo(b)}>{t('Undo import')}</Button> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </>
      )}

      {step === 1 && (
        <Card className="flex flex-col gap-4">
          <h2 className="m-0 font-display text-[21px] font-semibold">{t('2. Match your columns')}</h2>
          <p className="m-0">{t('We matched {a} of {b} columns. Check each one, and pick where the others should go.', { a: map.filter(Boolean).length, b: headers.length })}</p>
          {missing.length > 0 && (
            <Banner tone="warning"><b className="text-warning">! {t('Still needed:')}</b> {missing.map((f) => t(f.label)).join(', ')}{lang === 'hi' ? '।' : '.'} {t('Rows without these are kept aside.')}</Banner>
          )}
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full border-collapse">
              <thead><tr><th>{t('Column in your file')}</th><th>{t('Example')}</th><th>{t('Goes into Vidya as')}</th></tr></thead>
              <tbody>
                {headers.map((h, i) => (
                  <tr key={i}>
                    <td className="font-semibold">{h}</td>
                    <td className="max-w-60 truncate text-muted">{example(i)}</td>
                    <td className="py-1">
                      <Select
                        aria-label={t('Where should “{h}” go', { h })}
                        value={map[i]}
                        onChange={(e) => {
                          const v = e.target.value;
                          setMap(map.map((m, j) => (j === i ? v : m === v && v ? SKIP : m)));
                        }}
                      >
                        <option value={SKIP}>{t('Don’t import')}</option>
                        {FIELDS.map((f) => <option key={f.key} value={f.key}>{t(f.label)}</option>)}
                      </Select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex gap-3">
            <Button variant="ghost" onClick={() => setStep(0)}>{t('Back')}</Button>
            <span className="flex-1" />
            <Button disabled={busy || !map.includes('name') || !map.includes('class')} onClick={runCheck}>{busy ? t('Checking…') : t('Next: check rows')}</Button>
          </div>
        </Card>
      )}

      {step === 2 && check && (
        <Card className="flex flex-col gap-4">
          <h2 className="m-0 font-display text-[21px] font-semibold">{t('3. Check before import')}</h2>
          <p className="m-0 text-[14px] text-muted">{t('Nothing is saved yet.')}</p>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
            <div className="rounded-lg bg-success-soft p-4"><div className="text-[28px] font-bold">{nf.format(check.ready)}</div><div className="font-semibold text-success">✓ {t('Ready to import')}</div></div>
            <div className="rounded-lg bg-warning-soft p-4"><div className="text-[28px] font-bold">{nf.format(check.needFix)}</div><div className="font-semibold text-warning">! {t('Need a fix · kept aside')}</div></div>
            <div className="rounded-lg bg-sunken p-4"><div className="text-[28px] font-bold">{nf.format(check.siblingFamilies)}</div><div className="font-semibold text-muted">{t('Families with 2+ children (same parent phone)')}</div></div>
          </div>
          {check.problems.length > 0 && (
            <>
              <div className="max-h-[420px] overflow-auto rounded-lg border border-border">
                <table className="w-full border-collapse">
                  <thead className="sticky top-0"><tr><th>{t('Row')}</th><th>{t('Student')}</th><th>{t('Class')}</th><th>{t('Problem')}</th></tr></thead>
                  <tbody>
                    {check.problems.slice(0, 300).map((p) => (
                      <tr key={p.row}>
                        <td className="text-muted">{p.row}</td>
                        <td className="font-semibold">{p.name}</td>
                        <td>{p.cls || '—'}</td>
                        <td className="py-2 text-[14px]">{p.issues.join(' · ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {check.problems.length > 300 && <p className="m-0 text-[14px] text-muted">{t('Showing the first 300. Download the file to see all.')}</p>}
              <p className="m-0">
                {t('You can import the {n} now and fix the rest later:', { n: nf.format(check.ready) })}{' '}
                <button type="button" onClick={() => downloadProblems(check.problems)} className="min-h-12 font-semibold text-brand underline">{t('download the {n} rows', { n: nf.format(check.needFix) })}</button>{t(', fix them in Excel, and import that file.')}
              </p>
            </>
          )}
          <div className="flex gap-3">
            <Button variant="ghost" onClick={() => setStep(1)}>{t('Back')}</Button>
            <span className="flex-1" />
            <Button disabled={busy || check.ready === 0} onClick={runImport}>{busy ? t('Importing…') : t('Import {n} students', { n: nf.format(check.ready) })}</Button>
          </div>
        </Card>
      )}

      {step === 3 && done && (
        <Card className="flex flex-col items-start gap-4">
          <span className="flex size-14 items-center justify-center rounded-full bg-success-soft text-[28px] text-success">✓</span>
          <h2 className="m-0 font-display text-[26px] font-semibold">{t('{n} students imported', { n: nf.format(done.imported) })}</h2>
          <p className="m-0">{t('Nothing was sent to parents. Welcome messages come with the parent app.')}</p>
          {done.needFix > 0 && (
            <p className="m-0">
              {t('{n} rows were kept aside.', { n: nf.format(done.needFix) })}{' '}
              <button type="button" onClick={() => downloadProblems(done.problems)} className="min-h-12 font-semibold text-brand underline">{t('Download them to fix')}</button>{lang === 'hi' ? '।' : '.'}
            </p>
          )}
          <p className="m-0 text-[14px] text-muted">{t('You can undo this whole import for 7 days from this page.')}</p>
          <div className="flex gap-3">
            <Link href="/students" className="inline-flex min-h-12 items-center rounded-md bg-brand px-5 font-semibold text-on-brand no-underline hover:text-on-brand">{t('See all students')}</Link>
            <Button variant="secondary" onClick={() => { setStep(0); setFileName(''); setBody([]); setHeaders([]); }}>{t('Import another file')}</Button>
          </div>
        </Card>
      )}
    </>
  );
}
