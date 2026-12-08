'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { locale, rs } from '@/lib/money';
import { useLang, useT } from '@/lib/i18n/client';
import { Banner, Button, Card, Field, Input, Select } from '@/components/ui';
import { ageHint, DOC_LIST, GRADES, gradeLabel, SOURCES, stageLabel, type Admission, type ClassOpt, type Docs } from './types';

interface Family { students: { id: string; name: string; guardianName: string | null; address: string | null; cls: string | null }[] }
interface Preview { month: string; lines: { name: string; amountPaise: number }[]; totalPaise: number }
interface Admitted { studentId: string; admissionNo: string; cls: string; firstPaymentPaise: number }

type Values = {
  childName: string; dob: string; gender: string; grade: string; rte: boolean; transport: boolean;
  guardianName: string; motherName: string; phone: string; address: string; previousSchool: string; source: string; notes: string;
  status: 'ENQUIRY' | 'VISIT' | 'FORM'; visitOn: string; documents: Docs;
};

const empty: Values = {
  childName: '', dob: '', gender: '', grade: '', rte: false, transport: false, guardianName: '', motherName: '', phone: '',
  address: '', previousSchool: '', source: 'Walk-in', notes: '', status: 'ENQUIRY', visitOn: '', documents: {},
};
const fromAdmission = (a: Admission): Values => ({
  childName: a.childName, dob: a.dob?.slice(0, 10) ?? '', gender: a.gender ?? '', grade: a.grade, rte: a.rte, transport: a.transport,
  guardianName: a.guardianName ?? '', motherName: a.motherName ?? '', phone: a.phone, address: a.address ?? '', previousSchool: a.previousSchool ?? '',
  source: a.source ?? '', notes: a.notes ?? '', status: a.status === 'VISIT' || a.status === 'FORM' ? a.status : 'ENQUIRY', visitOn: a.visitOn?.slice(0, 10) ?? '', documents: a.documents ?? {},
});
// i18n-keys
const SEATS = [[false, 'Paid seat'], [true, 'RTE · from state lottery']] as const;

const digits = (p: string) => p.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');

/**
 * New admission (at the counter, about 3 minutes) or an existing one's details.
 * `admission` given → edit mode: saving changes the details; stage moves live on the page around it.
 */
export function AdmissionForm({ admission, classes, sessionStartYear, canEdit }: { admission?: Admission; classes: ClassOpt[]; sessionStartYear: number; canEdit: boolean }) {
  const router = useRouter();
  const t = useT();
  const lang = useLang();
  const editing = !!admission;
  const [v, setV] = useState<Values>(admission ? fromAdmission(admission) : empty);
  const [family, setFamily] = useState<Family['students']>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [sectionId, setSectionId] = useState('');
  const [admissionNo, setAdmissionNo] = useState('');
  const [err, setErr] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<'' | 'save' | 'admit'>('');
  const [done, setDone] = useState<Admitted | null>(null);

  const set = <K extends keyof Values>(k: K, val: Values[K]) => setV((x) => ({ ...x, [k]: val }));
  const phone = digits(v.phone);
  const phoneOk = /^[6-9]\d{9}$/.test(phone);
  const sections = useMemo(() => classes.filter((c) => c.grade === v.grade), [classes, v.grade]);
  const age = v.dob && v.grade ? ageHint(v.dob, v.grade, sessionStartYear, t) : null;

  // Pick the section with fewest children by default.
  useEffect(() => {
    if (!sections.find((s) => s.id === sectionId)) setSectionId(sections.length ? [...sections].sort((a, b) => a.students - b.students)[0].id : '');
  }, [sections, sectionId]);

  // Same family? (the parent's phone is already with us)
  useEffect(() => {
    if (!phoneOk) { setFamily([]); return; }
    let live = true;
    api<Family>(`/admissions/family?phone=${phone}`).then((f) => live && setFamily(f.students.filter((s) => s.id !== admission?.student?.id))).catch(() => live && setFamily([]));
    return () => { live = false; };
  }, [phone, phoneOk, admission?.student?.id]);

  // First payment preview: same rules as the real bill.
  useEffect(() => {
    if (!v.grade) { setPreview(null); return; }
    let live = true;
    const q = new URLSearchParams({ grade: v.grade, rte: v.rte ? '1' : '0', transport: v.transport ? '1' : '0' });
    if (phoneOk) q.set('phone', phone);
    const timer = setTimeout(() => api<Preview>('/admissions/preview?' + q).then((p) => live && setPreview(p)).catch(() => live && setPreview(null)), 200);
    return () => { live = false; clearTimeout(timer); };
  }, [v.grade, v.rte, v.transport, phone, phoneOk]);

  function body() {
    const n = (s: string) => (s.trim() ? s.trim() : null);
    return {
      childName: v.childName.trim(), dob: v.dob || null, gender: v.gender || null, grade: v.grade, rte: v.rte, transport: v.transport,
      guardianName: n(v.guardianName), motherName: n(v.motherName), phone: v.phone, address: n(v.address), previousSchool: n(v.previousSchool),
      source: v.source || null, notes: n(v.notes), visitOn: v.status === 'VISIT' && v.visitOn ? v.visitOn : editing ? v.visitOn || null : null, documents: v.documents,
    };
  }

  function check(admit: boolean) {
    const e: Record<string, string> = {};
    if (v.childName.trim().length < 2) e.childName = t('Write the child’s full name');
    if (!v.grade) e.grade = t('Pick the class');
    if (!phoneOk) e.phone = t('Enter a 10-digit mobile number');
    if (!editing && v.status === 'VISIT' && !v.visitOn) e.visitOn = t('Pick the visit date');
    if (admit && !v.dob) e.dob = t('Needed to admit (UDISE+ asks for it)');
    if (admit && !sectionId) e.section = sections.length ? t('Pick the section') : t('No {cls} section this session. Add one in the setup wizard.', { cls: gradeLabel(v.grade, t) });
    setErr(e);
    return !Object.keys(e).length;
  }

  function fail(e: unknown) {
    const ae = e as ApiError;
    const f = Object.fromEntries((ae.fields ?? []).map((x) => [x.field.replace(/^admit\./, ''), x.message]));
    setErr(f);
    setMsg({ ok: false, text: ae.message });
  }

  async function save() {
    setMsg(null);
    if (!check(false)) return;
    setBusy('save');
    try {
      if (editing) {
        await api(`/admissions/${admission!.id}`, { method: 'PATCH', body: body() });
        setMsg({ ok: true, text: t('✓ Saved') });
        router.refresh();
      } else {
        const r = await api<{ id: string }>('/admissions', { body: { ...body(), status: v.status } });
        router.push(`/admissions/${r.id}?saved=1`);
      }
    } catch (e) {
      fail(e);
    } finally {
      setBusy('');
    }
  }

  async function admit() {
    setMsg(null);
    if (!check(true)) return;
    setBusy('admit');
    try {
      const a = { classSectionId: sectionId, admissionNo: admissionNo.trim() || undefined };
      let r: Admitted;
      if (editing) {
        await api(`/admissions/${admission!.id}`, { method: 'PATCH', body: body() });
        r = await api<Admitted>(`/admissions/${admission!.id}/admit`, { body: a });
      } else {
        r = await api<Admitted>('/admissions', { body: { ...body(), status: 'FORM', admit: a } });
      }
      setDone(r);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      router.refresh();
    } catch (e) {
      fail(e);
    } finally {
      setBusy('');
    }
  }

  if (done) {
    return (
      <Card className="flex max-w-[640px] flex-col gap-3">
        <p className="m-0 text-[22px] font-bold text-success">✓ {t('{name} is admitted', { name: v.childName.trim().split(' ')[0] })}</p>
        <p className="m-0 text-[16px]">
          {t('Admission no.')} <b>{done.admissionNo}</b> · {done.cls} · {t('first payment')} <b>{rs(done.firstPaymentPaise)}</b>
        </p>
        <p className="m-0 text-[14px] text-muted">{t('The student is in the class list now, and this month’s bill (with the admission fee) is made.')}</p>
        <div className="flex flex-wrap gap-2">
          <Link href={`/fees/collect?student=${done.studentId}`} className="inline-flex min-h-12 items-center rounded-md bg-brand px-5 font-semibold text-on-brand no-underline hover:bg-brand-hover hover:text-on-brand">{t('Collect first payment')}</Link>
          <Link href={`/students/${done.studentId}`} className="inline-flex min-h-12 items-center rounded-md border border-border-strong bg-raised px-5 font-semibold no-underline">{t('Open profile')}</Link>
          <a href="/admissions/new" className="inline-flex min-h-12 items-center px-3 font-semibold">{t('New admission')}</a>
        </div>
      </Card>
    );
  }

  const ro = !canEdit;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
      <form onSubmit={(e) => { e.preventDefault(); save(); }} noValidate className="flex flex-col gap-5">
        <Card className="flex flex-col gap-4">
          <h2 className="m-0 font-display text-[21px] font-semibold">{t('Child')}</h2>
          <Field label={t('Child’s full name')} error={err.childName}>
            <Input value={v.childName} onChange={(e) => set('childName', e.target.value)} aria-invalid={!!err.childName} disabled={ro} maxLength={100} autoFocus={!editing} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('Class')} error={err.grade}>
              <Select value={v.grade} onChange={(e) => set('grade', e.target.value)} aria-invalid={!!err.grade} disabled={ro}>
                <option value="">{t('Pick…')}</option>
                {GRADES.map((g) => <option key={g} value={g}>{gradeLabel(g, t)}</option>)}
              </Select>
            </Field>
            <Field label={t('Date of birth')} hint={age ? `✓ ${age.text}` : t('Needed when admitting')} error={err.dob ?? (age && !age.ok ? age.text : undefined)}>
              <Input type="date" value={v.dob} onChange={(e) => set('dob', e.target.value)} aria-invalid={!!err.dob} disabled={ro} max={new Date().toISOString().slice(0, 10)} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('Gender')}>
              <Select value={v.gender} onChange={(e) => set('gender', e.target.value)} disabled={ro}>
                <option value="">{t('Not given')}</option><option value="FEMALE">{t('Girl')}</option><option value="MALE">{t('Boy')}</option><option value="OTHER">{t('Other')}</option>
              </Select>
            </Field>
            <Field label={t('Previous school')} hint={t('Leave empty for a first school')}>
              <Input value={v.previousSchool} onChange={(e) => set('previousSchool', e.target.value)} disabled={ro} maxLength={150} />
            </Field>
          </div>
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-1.5 text-[14px] font-semibold">{t('Seat type')}</legend>
            <div className="flex flex-wrap gap-2">
              {SEATS.map(([val, label]) => (
                <label key={label} className={`inline-flex min-h-12 cursor-pointer items-center rounded-full px-4 text-[15px] font-semibold ${v.rte === val ? 'border-2 border-brand bg-brand-soft text-brand' : 'border border-border-strong bg-raised'}`}>
                  <input type="radio" name="rte" checked={v.rte === val} onChange={() => set('rte', val)} className="sr-only" disabled={ro} />
                  {v.rte === val ? '✓ ' : ''}{t(label)}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex min-h-12 items-center gap-3">
            <input type="checkbox" checked={v.transport} onChange={(e) => set('transport', e.target.checked)} className="size-5" disabled={ro} /> {t('Will take the school bus')}
          </label>
        </Card>

        <Card className="flex flex-col gap-4">
          <h2 className="m-0 font-display text-[21px] font-semibold">{t('Family')}</h2>
          <Field label={t('Parent’s mobile number')} error={err.phone}>
            <Input inputMode="numeric" autoComplete="tel-national" value={v.phone} onChange={(e) => set('phone', e.target.value)} aria-invalid={!!err.phone} disabled={ro} placeholder="98100 00001" />
          </Field>
          {family.some((s) => s.name.trim().toLowerCase() === v.childName.trim().toLowerCase()) && (
            <Banner tone="danger"><b>! {t('{name} is already a student here', { name: v.childName.trim() })}</b> {t('with this phone. Check before admitting again.')}</Banner>
          )}
          {family.length > 0 && (
            <Banner tone="info">
              {t('This number is already with us:')} <b>{family[0].guardianName ?? t('parent')}</b>, {t('parent of')}{' '}
              {family.map((s, i) => <span key={s.id}>{i ? ', ' : ''}<Link href={`/students/${s.id}`}>{s.name}</Link>{s.cls ? ` (${s.cls})` : ''}</span>)}.
              {' '}{t('Same family: the sibling discount is added to the bill.')}
              {!ro && (!v.guardianName || !v.address) && (
                <button type="button" className="ml-2 min-h-12 font-semibold text-brand" onClick={() => setV((x) => ({ ...x, guardianName: x.guardianName || family[0].guardianName || '', address: x.address || family[0].address || '' }))}>
                  {t('Use same parent details')}
                </button>
              )}
            </Banner>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('Father’s / guardian’s name')}>
              <Input value={v.guardianName} onChange={(e) => set('guardianName', e.target.value)} disabled={ro} maxLength={100} />
            </Field>
            <Field label={t('Mother’s name')}>
              <Input value={v.motherName} onChange={(e) => set('motherName', e.target.value)} disabled={ro} maxLength={100} />
            </Field>
          </div>
          <Field label={t('Address')}>
            <Input value={v.address} onChange={(e) => set('address', e.target.value)} disabled={ro} maxLength={300} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('How did they hear of us?')}>
              <Select value={v.source} onChange={(e) => set('source', e.target.value)} disabled={ro}>
                <option value="">{t('Not asked')}</option>
                {SOURCES.map((s) => <option key={s} value={s}>{t(s)}</option>)}
              </Select>
            </Field>
            <Field label={t('Notes')} hint={t('e.g. wants a morning bus, will bring TC on Monday')}>
              <Input value={v.notes} onChange={(e) => set('notes', e.target.value)} disabled={ro} maxLength={1000} />
            </Field>
          </div>
        </Card>

        <Card className="flex flex-col gap-3">
          <h2 className="m-0 font-display text-[21px] font-semibold">{t('Documents')}</h2>
          {DOC_LIST.map((d) => (
            <label key={d.key} className="flex min-h-12 items-center gap-3">
              <input type="checkbox" checked={!!v.documents[d.key]} onChange={(e) => set('documents', { ...v.documents, [d.key]: e.target.checked })} className="size-5" disabled={ro} />
              <span>{t(d.label)} {d.note && <span className="block text-[13px] text-muted">{t(d.note)}</span>}</span>
            </label>
          ))}
        </Card>

        {canEdit && (
          <Card className="flex flex-col gap-4">
            {!editing && (
              <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
                <legend className="mb-1.5 text-[14px] font-semibold">{t('Not admitting today? Save it as')}</legend>
                <div className="flex flex-wrap gap-2">
                  {(['ENQUIRY', 'VISIT', 'FORM'] as const).map((s) => (
                    <label key={s} className={`inline-flex min-h-12 cursor-pointer items-center rounded-full px-4 text-[15px] font-semibold ${v.status === s ? 'border-2 border-brand bg-brand-soft text-brand' : 'border border-border-strong bg-raised'}`}>
                      <input type="radio" name="status" checked={v.status === s} onChange={() => set('status', s)} className="sr-only" />
                      {v.status === s ? '✓ ' : ''}{t(stageLabel[s])}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            {!editing && v.status === 'VISIT' && (
              <Field label={t('Visit date')} error={err.visitOn}>
                <Input type="date" value={v.visitOn} onChange={(e) => set('visitOn', e.target.value)} aria-invalid={!!err.visitOn} min={new Date().toISOString().slice(0, 10)} />
              </Field>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" variant="secondary" disabled={!!busy}>{busy === 'save' ? t('Saving…') : editing ? t('Save changes') : t('Save, admit later')}</Button>
              {msg && <span role="status" className={`font-semibold ${msg.ok ? 'text-success' : 'text-danger'}`}>{msg.text}</span>}
            </div>
          </Card>
        )}
      </form>

      <div className="flex flex-col gap-4">
        <Card className="flex flex-col gap-2 lg:sticky lg:top-4">
          <h2 className="m-0 font-display text-[21px] font-semibold">{t('First payment')}</h2>
          {!preview ? (
            <p className="m-0 text-muted">{t('Pick the class to see the fees.')}</p>
          ) : (
            <>
              <ul className="m-0 flex list-none flex-col gap-1 p-0">
                {preview.lines.map((l, i) => (
                  <li key={i} className="flex justify-between gap-3"><span>{l.name}</span><span className="tabular-nums">{rs(l.amountPaise)}</span></li>
                ))}
                {!preview.lines.length && <li className="text-muted">{t('No fees set for {cls} yet.', { cls: gradeLabel(v.grade, t) })}</li>}
              </ul>
              <div className="flex justify-between border-t border-border pt-2 text-[20px] font-bold"><span>{t('Total')}</span><span className="tabular-nums">{rs(preview.totalPaise)}</span></div>
              <span className="text-[13px] text-muted">{t('Bill for {month}, made when the child is admitted.', { month: new Date(preview.month + '-01T00:00:00Z').toLocaleDateString(locale(lang), { month: 'long', year: 'numeric', timeZone: 'UTC' }) })}</span>
            </>
          )}

          {canEdit && (
            <div className="mt-2 flex flex-col gap-3 border-t border-border pt-4">
              <Field label={t('Section')} error={err.section}>
                <Select value={sectionId} onChange={(e) => setSectionId(e.target.value)} disabled={!sections.length} aria-invalid={!!err.section}>
                  {!sections.length && <option value="">{v.grade ? t('No section') : t('Pick the class first')}</option>}
                  {sections.map((s) => <option key={s.id} value={s.id}>{s.name} · {t(s.students === 1 ? '{n} student' : '{n} students', { n: s.students })}</option>)}
                </Select>
              </Field>
              <Field label={t('Admission no.')} hint={t('Leave empty for the next number')}>
                <Input value={admissionNo} onChange={(e) => setAdmissionNo(e.target.value)} maxLength={20} />
              </Field>
              <Button type="button" onClick={admit} disabled={!!busy}>{busy === 'admit' ? t('Admitting…') : t('Admit {name}', { name: v.childName.trim().split(' ')[0] || t('child') })}</Button>
              {msg && !msg.ok && <span role="status" className="text-[14px] font-semibold text-danger">{msg.text}</span>}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
