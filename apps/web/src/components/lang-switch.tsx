'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';
import { LANG_COOKIE, type Lang } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/client';

/**
 * "हिंदी" / "English" button. Logged in: saves the choice on the user (PATCH /auth/lang sets the cookie).
 * Parent app: path="/parent/lang".
 * On the login page (`local`): only sets the cookie; the login form then saves that language on the user.
 */
export function LangSwitch({ local, path = '/auth/lang', onChange }: { local?: boolean; path?: string; onChange?: (l: Lang) => void }) {
  const lang = useLang();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const next: Lang = lang === 'hi' ? 'en' : 'hi';
  async function go() {
    setBusy(true);
    try {
      if (local) document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
      else await api(path, { method: 'PATCH', body: { lang: next } });
      onChange?.(next);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }
  return (
    <button type="button" onClick={go} disabled={busy} lang={next}
      aria-label={next === 'hi' ? 'हिंदी में देखें (Switch to Hindi)' : 'Switch to English (अंग्रेज़ी में देखें)'}
      className="inline-flex min-h-12 shrink-0 items-center rounded-md border border-border-strong bg-raised px-3 text-[15px] font-semibold text-brand hover:bg-brand-soft disabled:opacity-60 print:hidden">
      {next === 'hi' ? 'हिंदी' : 'English'}
    </button>
  );
}
