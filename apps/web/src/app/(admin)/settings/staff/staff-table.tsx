'use client';
import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { roleLabel, type Role } from '@/lib/types';
import { useLang, useT } from '@/lib/i18n/client';
import { locale } from '@/lib/money';
import { Banner, Button, Card, Chip, Field, Input, Select } from '@/components/ui';

export interface Staff {
  id: string;
  name: string;
  phone: string;
  role: Role;
  active: boolean;
  lastLoginAt: string | null;
}

const empty = { name: '', phone: '', role: 'TEACHER' as Role, password: '' };

export function StaffTable({ initial }: { initial: Staff[] }) {
  const t = useT();
  const lang = useLang();
  const [rows, setRows] = useState(initial);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(empty);
  const [err, setErr] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    setFields({});
    try {
      const u = await api<Staff>('/staff', { body: form });
      setRows((r) => [...r, u].sort((a, b) => a.name.localeCompare(b.name)));
      setDone(t('{name} can now log in with {phone} and the password you set.', { name: u.name, phone: u.phone }));
      setForm(empty);
      setOpen(false);
    } catch (e) {
      if (e instanceof ApiError) {
        setErr(e.message);
        setFields(Object.fromEntries(e.fields.map((f) => [f.field, f.message])));
      }
    } finally {
      setBusy(false);
    }
  }

  async function toggle(s: Staff) {
    setErr(null);
    try {
      const u = await api<Staff>(`/staff/${s.id}`, { method: 'PATCH', body: { active: !s.active } });
      setRows((r) => r.map((x) => (x.id === u.id ? u : x)));
    } catch (e) {
      if (e instanceof ApiError) setErr(e.message);
    }
  }

  async function reset(s: Staff) {
    const pw = window.prompt(t('New password for {name} (at least 8 characters). Tell them in person.', { name: s.name }));
    if (!pw) return;
    setErr(null);
    setDone(null);
    try {
      await api(`/staff/${s.id}/password`, { body: { password: pw } });
      setDone(t('Password changed for {name}.', { name: s.name }));
    } catch (e) {
      if (e instanceof ApiError) setErr(e.fields[0]?.message ?? e.message);
    }
  }

  return (
    <>
      {done && <Banner tone="success">✓ {done}</Banner>}
      {err && !open && <Banner tone="danger">! {err}</Banner>}
      {!open && (
        <div>
          <Button onClick={() => { setOpen(true); setDone(null); }}>+ {t('Add staff')}</Button>
        </div>
      )}
      {open && (
        <Card>
          <form onSubmit={add} className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] items-start gap-4">
            {err && <div className="col-span-full"><Banner tone="danger">! {err}</Banner></div>}
            <Field label={t('Full name')} error={fields.name}>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </Field>
            <Field label={t('Mobile number')} error={fields.phone}>
              <Input inputMode="numeric" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
            </Field>
            <Field label={t('Role')}>
              <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
                <option value="ADMIN">{t(roleLabel.ADMIN)}</option>
                <option value="ACCOUNTANT">{t(roleLabel.ACCOUNTANT)}</option>
                <option value="TEACHER">{t(roleLabel.TEACHER)}</option>
              </Select>
            </Field>
            <Field label={t('First password')} hint={t('Tell them in person. They can change it later.')} error={fields.password}>
              <Input value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} />
            </Field>
            <div className="col-span-full flex gap-3">
              <Button type="submit" disabled={busy}>{busy ? t('Saving…') : t('Save staff')}</Button>
              <Button type="button" variant="ghost" onClick={() => { setOpen(false); setErr(null); }}>{t('Cancel')}</Button>
            </div>
          </form>
        </Card>
      )}
      <section className="overflow-x-auto rounded-lg border border-border bg-raised">
        <table className="w-full border-collapse">
          <thead>
            <tr><th>{t('Name')}</th><th>{t('Mobile')}</th><th>{t('Role')}</th><th>{t('Status')}</th><th>{t('Last login')}</th><th></th></tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id}>
                <td className="font-semibold">{s.name}</td>
                <td>{s.phone}</td>
                <td>{t(roleLabel[s.role])}</td>
                <td>{s.active ? <Chip tone="success">✓ {t('Active')}</Chip> : <Chip>{t('Turned off')}</Chip>}</td>
                <td className="text-muted">{s.lastLoginAt ? new Date(s.lastLoginAt).toLocaleString(locale(lang), { dateStyle: 'medium', timeStyle: 'short' }) : t('Never')}</td>
                <td className="text-right whitespace-nowrap">
                  {s.role !== 'OWNER' && (
                    <Button variant="ghost" onClick={() => reset(s)}>{t('Reset password')}</Button>
                  )}
                  {s.role !== 'OWNER' && (
                    <Button variant={s.active ? 'danger' : 'secondary'} onClick={() => toggle(s)}>
                      {s.active ? t('Turn off login') : t('Turn on login')}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
