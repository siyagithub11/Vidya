'use client';
import { useT } from '@/lib/i18n/client';

export interface Slip { phone: string; guardianName: string | null; children: { id: string; name: string; cls: string | null }[]; tempPassword: string }

/** A cut-out slip for the parent: where to log in, phone, temporary password. Printed by the office; shown only once. */
export function ParentSlip({ slip, school }: { slip: Slip; school: string }) {
  const t = useT();
  const url = typeof window === 'undefined' ? '/parent/login' : `${window.location.origin}/parent/login`;
  return (
    <div className="slip flex break-inside-avoid flex-col gap-1 rounded-md border-2 border-dashed border-border-strong bg-raised p-4 text-[15px]">
      <b className="font-display text-[18px]">{school}</b>
      <span className="text-muted">{t('Parent login for {names}', { names: slip.children.map((c) => (c.cls ? `${c.name} (${c.cls})` : c.name)).join(', ') })}</span>
      <span>{t('Open')} <b className="break-all">{url}</b></span>
      <span>{t('Mobile number')}: <b className="tabular-nums">{slip.phone}</b></span>
      <span>{t('Password')}: <b className="font-mono text-[20px] tracking-wider">{slip.tempPassword}</b></span>
      <span className="text-[13px] text-muted">{t('You will choose your own password the first time you log in.')}</span>
    </div>
  );
}
