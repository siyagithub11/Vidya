'use client';
import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { useT } from '@/lib/i18n/client';
import { Banner, Button, Card, Field, Input } from '@/components/ui';

export interface School {
  name: string;
  board: string | null;
  udise: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
}

// i18n-keys
const FIELDS: { key: keyof School; label: string; hint?: string }[] = [
  { key: 'name', label: 'School name' },
  { key: 'board', label: 'Board', hint: 'CBSE, ICSE or state board' },
  { key: 'udise', label: 'UDISE+ code', hint: '11 digits' },
  { key: 'phone', label: 'Office phone' },
  { key: 'email', label: 'Office email' },
  { key: 'address', label: 'Address' },
  { key: 'city', label: 'City' },
  { key: 'state', label: 'State' },
  { key: 'pincode', label: 'PIN code' },
];

export function SchoolForm({ school, canEdit }: { school: School; canEdit: boolean }) {
  const t = useT();
  const [form, setForm] = useState(school);
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    setFields({});
    // Send only changed fields; empty text becomes null.
    const patch = Object.fromEntries(
      FIELDS.filter((f) => (form[f.key] ?? '') !== (school[f.key] ?? '')).map((f) => [f.key, form[f.key] === '' ? null : form[f.key]]),
    );
    try {
      await api('/school', { method: 'PATCH', body: patch });
      setMsg({ tone: 'success', text: '✓ ' + t('Saved') });
    } catch (e) {
      if (e instanceof ApiError) {
        setMsg({ tone: 'danger', text: '! ' + e.message });
        setFields(Object.fromEntries(e.fields.map((f) => [f.field, f.message])));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <form onSubmit={save} className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] items-start gap-4">
        {msg && <div className="col-span-full"><Banner tone={msg.tone}>{msg.text}</Banner></div>}
        {FIELDS.map((f) => (
          <Field key={f.key} label={t(f.label)} hint={f.hint && t(f.hint)} error={fields[f.key]}>
            <Input
              value={form[f.key] ?? ''}
              onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
              disabled={!canEdit}
              aria-invalid={!!fields[f.key]}
            />
          </Field>
        ))}
        {canEdit && (
          <div className="col-span-full">
            <Button type="submit" disabled={busy}>{busy ? t('Saving…') : t('Save changes')}</Button>
          </div>
        )}
      </form>
    </Card>
  );
}
