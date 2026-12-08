'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import { Banner, Button, Field, Input, Select } from '@/components/ui';
import { useT } from '@/lib/i18n/client';

export interface StudentValues {
  name: string;
  admissionNo: string;
  classSectionId: string;
  dob: string;
  gender: '' | 'MALE' | 'FEMALE' | 'OTHER';
  guardianName: string;
  guardianPhone: string;
  address: string;
  rte: boolean;
  transport: boolean;
}

export const emptyStudent: StudentValues = {
  name: '', admissionNo: '', classSectionId: '', dob: '', gender: '', guardianName: '', guardianPhone: '', address: '', rte: false, transport: false,
};

export function StudentForm({
  classes,
  initial = emptyStudent,
  studentId,
  classLocked,
  onDone,
}: {
  classes: { id: string; name: string }[];
  initial?: StudentValues;
  studentId?: string;
  classLocked?: string; // reason the class cannot be changed (closed session)
  onDone?: () => void;
}) {
  const router = useRouter();
  const t = useT();
  const [v, setV] = useState(initial);
  const [err, setErr] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof StudentValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setV({ ...v, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    setFields({});
    const body: Record<string, unknown> = {
      name: v.name,
      classSectionId: v.classSectionId,
      dob: v.dob || null,
      gender: v.gender || null,
      guardianName: v.guardianName,
      guardianPhone: v.guardianPhone.trim() || null,
      address: v.address,
      rte: v.rte,
      transport: v.transport,
    };
    if (v.admissionNo.trim()) body.admissionNo = v.admissionNo.trim();
    if (studentId) {
      // Send only what changed, so the audit log shows exactly what was edited.
      for (const k of Object.keys(body)) {
        const before = initial[k as keyof StudentValues];
        const now = v[k as keyof StudentValues];
        if (before === now) delete body[k];
      }
      if (classLocked) delete body.classSectionId;
    }
    try {
      if (studentId) {
        if (Object.keys(body).length) await api(`/students/${studentId}`, { method: 'PATCH', body });
        onDone?.();
        router.refresh();
      } else {
        const s = await api<{ id: string }>('/students', { body });
        router.push(`/students/${s.id}`);
      }
    } catch (e) {
      if (e instanceof ApiError) {
        setErr(e.message);
        setFields(Object.fromEntries(e.fields.map((f) => [f.field, f.message])));
      } else setErr(t('Could not save. Check your internet and try again.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] items-start gap-4">
      {err && <div className="col-span-full"><Banner tone="danger">! {err}</Banner></div>}
      <Field label={t("Student's full name")} error={fields.name}>
        <Input value={v.name} onChange={set('name')} required aria-invalid={!!fields.name} autoFocus={!studentId} />
      </Field>
      <Field label={t('Class')} error={fields.classSectionId} hint={classLocked}>
        <Select value={v.classSectionId} onChange={set('classSectionId')} required disabled={!!classLocked} aria-invalid={!!fields.classSectionId}>
          <option value="">{t('Pick a class')}</option>
          {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </Field>
      <Field label={t('Admission number')} hint={studentId ? undefined : t('Leave empty to get the next number')} error={fields.admissionNo}>
        <Input value={v.admissionNo} onChange={set('admissionNo')} aria-invalid={!!fields.admissionNo} />
      </Field>
      <Field label={t('Date of birth')} hint={t('Needed for UDISE+ and the TC')} error={fields.dob}>
        <Input type="date" value={v.dob} onChange={set('dob')} aria-invalid={!!fields.dob} />
      </Field>
      <Field label={t('Gender')} error={fields.gender}>
        <Select value={v.gender} onChange={set('gender')}>
          <option value="">{t('Not given')}</option>
          <option value="FEMALE">{t('Girl')}</option>
          <option value="MALE">{t('Boy')}</option>
          <option value="OTHER">{t('Other')}</option>
        </Select>
      </Field>
      <Field label={t('Parent / guardian name')} error={fields.guardianName}>
        <Input value={v.guardianName} onChange={set('guardianName')} />
      </Field>
      <Field label={t('Parent mobile')} hint={t('Gets fee messages and the parent app login')} error={fields.guardianPhone}>
        <Input inputMode="numeric" value={v.guardianPhone} onChange={set('guardianPhone')} aria-invalid={!!fields.guardianPhone} />
      </Field>
      <Field label={t('Address')} error={fields.address}>
        <Input value={v.address} onChange={set('address')} />
      </Field>
      <label className="flex min-h-12 items-center gap-3 self-end">
        <input type="checkbox" checked={v.rte} onChange={set('rte')} className="size-6 accent-[var(--brand)]" />
        <span className="font-semibold">{t('RTE seat (25% quota)')}</span>
      </label>
      <label className="flex min-h-12 items-center gap-3 self-end">
        <input type="checkbox" checked={v.transport} onChange={set('transport')} className="size-6 accent-[var(--brand)]" />
        <span className="font-semibold">{t('Uses the school bus')}</span>
      </label>
      <div className="col-span-full flex gap-3">
        <Button type="submit" disabled={busy}>{busy ? t('Saving…') : studentId ? t('Save changes') : t('Add student')}</Button>
        {onDone && <Button type="button" variant="ghost" onClick={onDone}>{t('Cancel')}</Button>}
      </div>
    </form>
  );
}
