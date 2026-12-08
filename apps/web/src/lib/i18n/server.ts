import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { asLang, LANG_COOKIE, makeT, type Lang, type T } from './core';

/** The language of this request (from the cookie set at login or by the header switch). */
export const getLang = cache(async (): Promise<Lang> => asLang((await cookies()).get(LANG_COOKIE)?.value));

/** For Server Components: `const t = await getT();` */
export async function getT(): Promise<T> {
  return makeT(await getLang());
}
