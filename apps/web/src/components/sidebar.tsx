'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { clearOffline, getOutbox } from '@/lib/offline/att-store';
import type { Role } from '@/lib/types';
import { useT } from '@/lib/i18n/client';

// Same order as the desktop design (Owner-Desktop board). `ready: false` items arrive in later releases.
// i18n-keys
const NAV: { label: string; href: string; ready: boolean; roles?: Role[] }[] = [
  { label: 'Dashboard', href: '/home', ready: true },
  { label: 'Admissions', href: '/admissions', ready: true, roles: ['OWNER', 'ADMIN', 'ACCOUNTANT'] },
  { label: 'Students', href: '/students', ready: true, roles: ['OWNER', 'ADMIN', 'ACCOUNTANT'] },
  { label: 'Fees', href: '/fees', ready: true, roles: ['OWNER', 'ADMIN', 'ACCOUNTANT'] },
  { label: 'Attendance', href: '/attendance', ready: true, roles: ['OWNER', 'ADMIN', 'TEACHER'] },
  { label: 'My class', href: '/my-class', ready: true, roles: ['TEACHER'] },
  { label: 'Reports', href: '/reports', ready: true, roles: ['OWNER', 'ADMIN', 'ACCOUNTANT'] },
  { label: 'Setup wizard', href: '/setup', ready: true, roles: ['OWNER', 'ADMIN'] },
  { label: 'School details', href: '/settings/school', ready: true },
  { label: 'My password', href: '/settings/password', ready: true },
  { label: 'Staff & roles', href: '/settings/staff', ready: true, roles: ['OWNER', 'ADMIN'] },
  { label: 'School website', href: '/settings/website', ready: true, roles: ['OWNER', 'ADMIN'] },
  { label: 'Audit log', href: '/settings/audit', ready: true, roles: ['OWNER', 'ADMIN'] },
  { label: 'Backup', href: '/settings/backup', ready: true, roles: ['OWNER'] },
];

function NavList({ role, onLogout }: { role: Role; onLogout: () => void }) {
  const path = usePathname();
  const t = useT();
  return (
    <>
      {NAV.filter((n) => !n.roles || n.roles.includes(role)).map((n) => {
        const on = path === n.href || path.startsWith(n.href + '/');
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={on ? 'page' : undefined}
            className={`flex min-h-12 items-center justify-between rounded-md px-3 text-[15px] no-underline ${on ? 'bg-brand-soft font-bold text-brand' : 'font-medium text-ink hover:bg-sunken'}`}
          >
            {t(n.label)}
            {!n.ready && <span className="text-[13px] font-normal text-muted">{t('Soon')}</span>}
          </Link>
        );
      })}
      <button onClick={onLogout} className="mt-auto flex min-h-12 items-center rounded-md px-3 text-left text-[15px] font-medium text-ink hover:bg-sunken">
        {t('Log out')}
      </button>
    </>
  );
}

function useLogout() {
  const router = useRouter();
  const t = useT();
  return async () => {
    const unsent = getOutbox().length;
    if (unsent && !window.confirm(t('{n} attendance saved on this phone is not sent yet. Log out and lose it?', { n: unsent }))) return;
    await api('/auth/logout', { method: 'POST' });
    clearOffline();
    router.replace('/login');
    router.refresh();
  };
}

/** Laptop and bigger: the menu is always on the left. */
export function Sidebar({ role }: { role: Role }) {
  const logout = useLogout();
  const t = useT();
  return (
    <nav aria-label={t('Main menu')} className="hidden w-[240px] shrink-0 flex-col gap-0.5 border-r border-border bg-raised px-3 py-5 lg:flex print:hidden">
      <span className="px-3 pb-4 font-display text-[26px] font-bold text-brand">Vidya</span>
      <NavList role={role} onLogout={logout} />
    </nav>
  );
}

/** Phone and tablet: a Menu button in the top bar opens the same menu as a panel. */
export function MobileMenu({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const logout = useLogout();
  const t = useT();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open]);

  return (
    <div className="lg:hidden print:hidden">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-controls="mobile-menu"
        className="-ml-2 flex min-h-12 min-w-12 items-center gap-2 rounded-md px-2 text-[15px] font-semibold text-brand hover:bg-sunken"
      >
        <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
        {t('Menu')}
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label={t('Menu')}>
          <nav id="mobile-menu" aria-label={t('Main menu')} className="flex h-full w-[280px] max-w-[85vw] flex-col gap-0.5 overflow-y-auto bg-raised px-3 py-4 shadow-card">
            <div className="flex items-center justify-between px-3 pb-3">
              <span className="font-display text-[26px] font-bold text-brand">Vidya</span>
              <button type="button" onClick={() => setOpen(false)} className="flex min-h-12 min-w-12 items-center justify-center rounded-md text-[15px] font-semibold text-brand hover:bg-sunken">
                {t('Close')}
              </button>
            </div>
            <NavList role={role} onLogout={logout} />
          </nav>
          <button type="button" aria-label={t('Close menu')} onClick={() => setOpen(false)} className="flex-1 bg-ink/40" />
        </div>
      )}
    </div>
  );
}
