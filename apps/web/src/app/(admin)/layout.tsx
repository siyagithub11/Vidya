import { serverApi } from '@/lib/server-api';
import { roleLabel, type Me } from '@/lib/types';
import { MobileMenu, Sidebar } from '@/components/sidebar';
import { LangSwitch } from '@/components/lang-switch';
import { getT } from '@/lib/i18n/server';
import { OfflineSync } from '@/components/offline-sync';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const [me, t] = await Promise.all([serverApi<Me>('/auth/me'), getT()]);
  return (
    <div className="flex min-h-screen">
      <Sidebar role={me.user.role} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-16 items-center gap-3 border-b border-border bg-raised px-4 lg:gap-4 lg:px-8 print:hidden">
          <MobileMenu role={me.user.role} />
          <span className="min-w-0 flex-1 truncate font-semibold">{me.school.name}</span>
          {me.session && (
            <span className="hidden text-[14px] text-muted sm:inline">
              {t('Session')} <b className="text-ink">{me.session.name}</b>
            </span>
          )}
          <span className="hidden text-[14px] text-muted md:inline">
            {me.user.name} · {t(roleLabel[me.user.role])}
          </span>
          <LangSwitch />
        </header>
        <OfflineSync userId={me.user.id} role={me.user.role} />
        <main className="flex w-full max-w-[1240px] flex-col gap-5 px-4 py-5 lg:px-8 lg:py-6 print:p-0">{children}</main>
      </div>
    </div>
  );
}
