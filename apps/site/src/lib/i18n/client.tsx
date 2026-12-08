'use client';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { makeT, type Lang, type T } from './core';

const Ctx = createContext<Lang>('en');

export function I18nProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  return <Ctx.Provider value={lang}>{children}</Ctx.Provider>;
}

export const useLang = () => useContext(Ctx);

/** For Client Components: `const t = useT();` */
export function useT(): T {
  const lang = useContext(Ctx);
  return useMemo(() => makeT(lang), [lang]);
}
