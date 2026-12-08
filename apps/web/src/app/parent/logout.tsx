'use client';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useT } from '@/lib/i18n/client';

export function LogoutButton() {
  const t = useT();
  const router = useRouter();
  return (
    <button type="button" className="min-h-12 rounded-md px-2 text-[15px] font-semibold text-muted hover:text-ink"
      onClick={async () => { await api('/parent/logout', { method: 'POST' }).catch(() => null); router.replace('/parent/login'); router.refresh(); }}>
      {t('Log out')}
    </button>
  );
}
