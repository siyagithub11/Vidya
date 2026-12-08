// Shared school helpers: used by the API (validation) and the web app (labels).

/** Grades in teaching order. Sections are separate (A, B …). */
export const GRADES = ['Nursery', 'LKG', 'UKG', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'] as const;
export type Grade = (typeof GRADES)[number];

/** "8" → "Class 8", "UKG" → "UKG" */
export function gradeLabel(grade: string): string {
  return /^\d+$/.test(grade) ? `Class ${grade}` : grade;
}

/** Short class name used in tables: "8B", "UKG A" */
export function className(grade: string, section: string): string {
  return /^\d+$/.test(grade) ? `${grade}${section}` : `${grade} ${section}`;
}

const ROMAN: Record<string, string> = {
  I: '1', II: '2', III: '3', IV: '4', V: '5', VI: '6', VII: '7', VIII: '8', IX: '9', X: '10', XI: '11', XII: '12',
};
const WORDS: Record<string, string> = {
  NURSERY: 'Nursery', NUR: 'Nursery', PREKG: 'Nursery', PLAYGROUP: 'Nursery', PG: 'Nursery',
  LKG: 'LKG', KG1: 'LKG', UKG: 'UKG', KG2: 'UKG',
  FIRST: '1', SECOND: '2', THIRD: '3', FOURTH: '4', FIFTH: '5', SIXTH: '6',
  SEVENTH: '7', EIGHTH: '8', NINTH: '9', TENTH: '10', ELEVENTH: '11', TWELFTH: '12',
};

/**
 * Read a class as people write it in Excel.
 * "8B", "8-B", "VIII B", "Class 8 - B", "Std. VIII(B)", "U.K.G. A", "UKG" + section column "A".
 * Returns null when it cannot be read with confidence. Section is '' when none was written.
 */
export function parseClass(raw: string, sectionRaw?: string): { grade: Grade; section: string } | null {
  if (!raw) return null;
  let s = String(raw).toUpperCase().replace(/\./g, '').replace(/\b(CLASS|STD|STANDARD|GRADE)\b/g, ' ');
  s = s.replace(/[()\-_/,]/g, ' ').replace(/\s+/g, ' ').trim();
  const compact = s.replace(/\s/g, '');

  let grade: string | undefined;
  let rest = '';
  // Words first (UKG, NURSERY …), longest match.
  for (const w of Object.keys(WORDS).sort((a, b) => b.length - a.length)) {
    if (compact.startsWith(w)) {
      grade = WORDS[w];
      rest = compact.slice(w.length);
      break;
    }
  }
  if (!grade) {
    const num = compact.match(/^(\d{1,2})(?:ST|ND|RD|TH)?(.*)$/);
    if (num) {
      grade = String(Number(num[1]));
      rest = num[2];
    } else {
      // Roman numerals need a separator or a single-letter section after them: "VIII B", "VIIIB".
      const parts = s.split(' ');
      if (ROMAN[parts[0]]) {
        grade = ROMAN[parts[0]];
        rest = parts.slice(1).join('');
      } else {
        for (const r of Object.keys(ROMAN).sort((a, b) => b.length - a.length)) {
          if (compact.startsWith(r) && compact.length === r.length + 1) {
            grade = ROMAN[r];
            rest = compact.slice(r.length);
            break;
          }
        }
      }
    }
  }
  if (!grade || !(GRADES as readonly string[]).includes(grade)) return null;

  const section = (sectionRaw ? String(sectionRaw).toUpperCase().replace(/[^A-Z]/g, '') : rest.replace(/^SEC(TION)?/, '')).trim();
  // Empty section is allowed here: the API fills it in when the class has only one section.
  if (section !== '' && !/^[A-Z]$/.test(section)) return null;
  return { grade: grade as Grade, section };
}

/**
 * Read a date of birth. Day comes first in India: "05/07/2014" is 5 July.
 * Accepts dd/mm/yyyy, dd-mm-yyyy, dd.mm.yy, yyyy-mm-dd, "5 Jul 2014", and Excel serial numbers.
 */
export function parseDate(raw: unknown): Date | null {
  if (raw == null || raw === '') return null;
  if (raw instanceof Date) return isNaN(raw.getTime()) ? null : utc(raw.getFullYear(), raw.getMonth() + 1, raw.getDate());
  const s = String(raw).trim();
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    // Excel serial date (days since 1899-12-30)
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 86400000);
    return utc(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return utc(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})$/);
  if (m) {
    let y = +m[3];
    if (y < 100) y += y > new Date().getFullYear() % 100 ? 1900 : 2000;
    return utc(y, +m[2], +m[1]);
  }
  m = s.match(/^(\d{1,2})[\s\-]([A-Za-z]{3,9})[\s\-,]+(\d{4})$/);
  if (m) {
    const mon = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(m[2].slice(0, 3).toLowerCase());
    if (mon >= 0) return utc(+m[3], mon + 1, +m[1]);
  }
  return null;
}

function utc(y: number, mo: number, d: number): Date | null {
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return dt;
}

export function parseGender(raw: unknown): 'MALE' | 'FEMALE' | 'OTHER' | null {
  const s = String(raw ?? '').trim().toUpperCase();
  if (['M', 'MALE', 'BOY', 'B', 'पुरुष', 'लड़का'].includes(s)) return 'MALE';
  if (['F', 'FEMALE', 'GIRL', 'G', 'महिला', 'लड़की'].includes(s)) return 'FEMALE';
  if (['O', 'OTHER', 'T', 'TRANSGENDER'].includes(s)) return 'OTHER';
  return null;
}

export function parseYesNo(raw: unknown): boolean {
  return ['Y', 'YES', 'TRUE', '1', 'RTE', 'हाँ', 'HAAN'].includes(String(raw ?? '').trim().toUpperCase());
}

/** Indian mobile → 10 digits, or null. */
export function parsePhone(raw: unknown): string | null {
  const s = String(raw ?? '').replace(/[\s\-()]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(s) ? s : null;
}
