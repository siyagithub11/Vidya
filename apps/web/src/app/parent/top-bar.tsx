import Link from 'next/link';
import { LangSwitch } from '@/components/lang-switch';
import { LogoutButton } from './logout';

/** School name, language and log out, on every parent page. */
export function TopBar({ school, back, backLabel }: { school: string; back?: string; backLabel?: string }) {
  return (
    <header className="sticky top-0 z-10 flex min-h-16 items-center gap-2 border-b border-border bg-raised px-4 print:hidden">
      {back ? <Link href={back} className="min-h-12 content-center pr-2 font-semibold">← {backLabel}</Link> : <span className="font-display text-[22px] font-bold text-brand">Vidya</span>}
      <span className="min-w-0 flex-1 truncate text-right text-[14px] text-muted">{school}</span>
      <LangSwitch path="/parent/lang" />
      <LogoutButton />
    </header>
  );
}
