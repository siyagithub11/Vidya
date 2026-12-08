// Checks the Hindi screens.  Run: pnpm --filter @vidya/site i18n:check [path-filter]
// 1. every t('…') text has a Hindi entry;  2. lists English text in .tsx that is not inside t() yet.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { hi } from '../src/lib/i18n/hi';

const root = join(__dirname, '../src');
const only = process.argv[2];
const files: string[] = [];
const walk = (d: string) => readdirSync(d).forEach((f) => { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) && !p.includes('/lib/i18n/') && files.push(p); });
walk(root);

let missing = 0, leftovers = 0;
const T_CALL = /\bt\(\s*(['"`])((?:\\.|(?!\1).)*?)\1/g;
// t(n === 1 ? 'one' : 'many', …): the strings inside a ternary first argument.
const T_TERNARY = /\bt\(\s*[^'"`(),]+\?\s*(['"])((?:\\.|(?!\1).)*?)\1\s*:\s*(['"])((?:\\.|(?!\3).)*?)\3/g;
// Text between tags, and text in props people read.
const JSX_TEXT = />\s*([^<>{}\n]*[A-Za-z]{2,}[^<>{}\n]*?)\s*(?=<|\{)/g;
const PROPS = /\b(label|placeholder|title|aria-label|sub|hint|alt)=["']([^"']*[A-Za-z]{2,}[^"']*)["']/g;
for (const f of files) {
  const rel = relative(root, f);
  if (only && !rel.includes(only)) continue;
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(T_CALL)) {
    const key = m[2].replace(/\\(['"`])/g, '$1');
    if (m[1] === '`' && key.includes('${')) { console.log(`DYNAMIC ${rel}: t(\`${key}\`) — use {vars} instead`); missing++; continue; }
    if (!(key in hi)) { console.log(`MISSING ${rel}: ${JSON.stringify(key)}`); missing++; }
  }
  for (const m of src.matchAll(T_TERNARY)) for (const key of [m[2], m[4]]) {
    if (!(key in hi)) { console.log(`MISSING ${rel}: ${JSON.stringify(key)}`); missing++; }
  }
  // Texts passed through a variable, e.g. NAV labels: mark the array with  // i18n-keys  and every '…' on following lines until a blank line is checked.
  for (const block of src.split('// i18n-keys').slice(1)) {
    for (const m of block.split(/\n\s*\n/)[0].matchAll(/(['"])((?:\\.|(?!\1).)*?[A-Za-z]{2,}(?:\\.|(?!\1).)*?)\1/g)) {
      const key = m[2];
      if (key.startsWith('/') || /^[A-Z_]+$/.test(key) || /^[a-z]+$/.test(key)) continue;
      if (!(key in hi)) { console.log(`MISSING ${rel}: ${JSON.stringify(key)} (i18n-keys)`); missing++; }
    }
  }
  if (!rel.endsWith('.tsx')) continue;
  const left: string[] = [];
  for (const m of src.matchAll(JSX_TEXT)) { const s = m[1].trim(); if (s && !/^[\w.]+\(|=>|&&|\?\s|^\/\//.test(s)) left.push(s); }
  for (const m of src.matchAll(PROPS)) left.push(`${m[1]}="${m[2]}"`);
  if (left.length) { leftovers += left.length; console.log(`ENGLISH ${rel} (${left.length}): ${left.slice(0, 12).map((s) => JSON.stringify(s)).join(', ')}${left.length > 12 ? ' …' : ''}`); }
}
console.log(`\n${missing} t() texts without Hindi · ${leftovers} English texts not wrapped in t() · ${Object.keys(hi).length} Hindi entries`);
process.exitCode = missing ? 1 : 0;
