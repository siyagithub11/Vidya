// Hindi screens. The English text in the code is the key; `hi` maps it to Hindi.
// A missing entry simply shows the English text, so nothing ever breaks.
import { hi, hiApiPatterns } from './hi';

export type Lang = 'en' | 'hi';
export type Vars = Record<string, string | number | null | undefined>;
export type T = (text: string, vars?: Vars) => string;
export const LANG_COOKIE = 'vidya_lang';

const fill = (s: string, vars?: Vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] == null ? m : String(vars[k]))) : s);

export const asLang = (v: string | undefined | null): Lang => (v === 'hi' ? 'hi' : 'en');

// A key may carry a context after "|" when one English word needs two Hindi words,
// e.g. t('Open|verb') → "खोलें" but t('Open') → "खुला". English shows the part before "|".
const plain = (s: string) => s.replace(/\|[a-z]+$/, '');

/** t('{n} students', { n: 5 }) → "5 विद्यार्थी" in Hindi, "5 students" in English. */
export function makeT(lang: Lang): T {
  return (text, vars) => fill(lang === 'hi' ? hi[text] ?? plain(text) : plain(text), vars);
}

/** Messages that come from the API (errors, validation). Exact text first, then patterns for messages with names or amounts in them. */
export function translateApi(lang: Lang, msg: string): string {
  if (lang !== 'hi') return msg;
  if (hi[msg]) return hi[msg];
  for (const [re, to] of hiApiPatterns) {
    const m = msg.match(re);
    if (m) return to(...m.slice(1));
  }
  return msg;
}

const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const HI_MONTHS = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
/** Month names inside text from the API ("Apr 2026", "Late fine · Apr 2026", "April") → Hindi. Other words are left as they are. */
export function localizeMonths(lang: Lang, s: string): string {
  if (lang !== 'hi') return s;
  return s
    .replace(/\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\b/g, (m) => HI_MONTHS[EN_MONTHS.findIndex((x) => x.startsWith(m.slice(0, 3)))])
    .replace(/^Late fine · /, 'लेट फ़ाइन · ');
}
/** Hindi month name, 0 = January. */
export const hiMonth = (i: number) => HI_MONTHS[i];
