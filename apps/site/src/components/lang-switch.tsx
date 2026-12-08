'use client';
import { useRouter } from 'next/navigation';
import { LANG_COOKIE } from '@/lib/i18n/core';
import { useLang } from '@/lib/i18n/client';

/** "हिंदी" / "English" button: keeps the choice in a cookie for this browser. */
export function LangSwitch() {
  const lang = useLang();
  const router = useRouter();
  const next = lang === 'hi' ? 'en' : 'hi';
  return (
    <button type="button" lang={next}
      onClick={() => { document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`; router.refresh(); }}
      aria-label={next === 'hi' ? 'हिंदी में देखें (Switch to Hindi)' : 'Switch to English (अंग्रेज़ी में देखें)'}
      className="inline-flex min-h-12 shrink-0 items-center rounded-md border border-border-strong bg-raised px-3 text-[15px] font-semibold text-brand hover:bg-brand-soft">
      {next === 'hi' ? 'हिंदी' : 'English'}
    </button>
  );
}
