'use client';

import Link from 'next/link';
import { useState } from 'react';
import { api } from '@/lib/api';
import { Banner } from '@/components/ui';
import { useT } from '@/lib/i18n/client';
import { rich } from '../rich';

type Cls = { id: string; name: string; students: number; classTeacher: { id: string; name: string } | null };

export function TeacherPicker({ classes, people, closed, canEdit }: { classes: Cls[]; people: { id: string; name: string; role: string }[]; closed: boolean; canEdit: boolean }) {
  const [value, setValue] = useState<Record<string, string>>(() => Object.fromEntries(classes.map((c) => [c.id, c.classTeacher?.id ?? ''])));
  const t = useT();
  const [state, setState] = useState<Record<string, 'saving' | 'saved' | string>>({});

  async function pick(id: string, userId: string) {
    const before = value[id];
    setValue((v) => ({ ...v, [id]: userId }));
    setState((s) => ({ ...s, [id]: 'saving' }));
    try {
      await api(`/school/classes/${id}/teacher`, { method: 'PATCH', body: { userId: userId || null } });
      setState((s) => ({ ...s, [id]: 'saved' }));
    } catch (e) {
      setValue((v) => ({ ...v, [id]: before }));
      setState((s) => ({ ...s, [id]: e instanceof Error ? e.message : t('Could not save') }));
    }
  }

  return (
    <>
      {closed && <Banner tone="warning"><b>! {t('This session is closed.')}</b> {t('Class teachers can only be seen.')}</Banner>}
      {people.length === 0 && (
        <Banner tone="warning"><b>! {t('No teachers have a login yet.')}</b> {rich(t('{link} first.'), { link: <Link href="/settings/staff">{t('Add teachers in Staff & roles')}</Link> })}</Banner>
      )}
      <p className="m-0 text-[15px] text-muted">{t('Changes save as soon as you pick a name. One teacher can have more than one class.')}</p>
      <section className="overflow-x-auto rounded-lg border border-border bg-raised">
        <table className="w-full border-collapse">
          <thead><tr><th>{t('Class')}</th><th className="text-right">{t('Students')}</th><th>{t('Class teacher')}</th><th><span className="sr-only">{t('Saved')}</span></th></tr></thead>
          <tbody>
            {classes.map((c) => {
              const st = state[c.id];
              return (
                <tr key={c.id}>
                  <td className="font-semibold">{c.name}</td>
                  <td className="text-right tabular-nums">{c.students}</td>
                  <td>
                    <select
                      aria-label={t('Class teacher of {cls}', { cls: c.name })}
                      value={value[c.id]}
                      disabled={closed || !canEdit || st === 'saving'}
                      onChange={(e) => pick(c.id, e.target.value)}
                      className="min-h-12 w-full min-w-[200px] rounded-md border border-border-strong bg-raised px-3 text-[16px]"
                    >
                      <option value="">{t('Not set')}</option>
                      {people.map((p) => <option key={p.id} value={p.id}>{p.name}{p.role === 'ADMIN' ? ` ${t('(office)')}` : ''}</option>)}
                    </select>
                  </td>
                  <td className="text-[14px]" aria-live="polite">
                    {st === 'saving' ? <span className="text-muted">{t('Saving…')}</span> : st === 'saved' ? <span className="font-semibold text-success">✓ {t('Saved')}</span> : st ? <span className="font-semibold text-danger">! {st}</span> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </>
  );
}
