import type { T } from '@/lib/i18n/core';

export type Stage = 'ENQUIRY' | 'VISIT' | 'FORM' | 'ADMITTED' | 'NOT_JOINING';
export type Docs = Partial<Record<'birth' | 'address' | 'photo' | 'aadhaar', boolean>>;

export interface Admission {
  id: string;
  childName: string;
  dob: string | null;
  gender: 'MALE' | 'FEMALE' | 'OTHER' | null;
  grade: string;
  rte: boolean;
  transport: boolean;
  guardianName: string | null;
  motherName: string | null;
  phone: string;
  address: string | null;
  previousSchool: string | null;
  source: string | null;
  notes: string | null;
  status: Stage;
  visitOn: string | null;
  documents: Docs;
  closedReason: string | null;
  createdAt: string;
  touchedAt: string;
  createdBy: { name: string };
  student: { id: string; admissionNo: string; cls: string | null } | null;
  history: { id: string; summary: string; at: string }[];
}

export interface ClassOpt { id: string; name: string; grade: string; students: number }

/** English names; show with t(stageLabel[s]). */
// i18n-keys
export const stageLabel: Record<Stage, string> = { ENQUIRY: 'Enquiry', VISIT: 'Visit booked', FORM: 'Form filled', ADMITTED: 'Admitted', NOT_JOINING: 'Not joining' };

/** Stored as English; show with t(s). */
// i18n-keys
export const SOURCES = ['Walk-in', 'Phone call', 'Referral', 'Website', 'Other'] as const;

// i18n-keys
export const DOC_LIST: { key: keyof Docs; label: string; note?: string }[] = [
  { key: 'birth', label: 'Birth certificate' },
  { key: 'address', label: 'Address proof' },
  { key: 'photo', label: 'Child’s photo' },
  { key: 'aadhaar', label: 'Aadhaar', note: 'Optional. Admission is never refused without it.' },
];

export const GRADES = ['Nursery', 'LKG', 'UKG', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
/** "3" → "Class 3" (with t: "कक्षा 3"); Nursery/LKG/UKG stay as they are. */
export const gradeLabel = (g: string, t?: T) => (/^\d+$/.test(g) ? (t ? t('Class {n}', { n: g }) : `Class ${g}`) : g);

/** Usual age on 31 March for each class (Nursery 3, LKG 4, UKG 5, Class 1 is 6 …). */
export function ageHint(dob: string, grade: string, sessionStartYear: number, t: T): { ok: boolean; text: string } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) return null;
  const want = grade === 'Nursery' ? 3 : grade === 'LKG' ? 4 : grade === 'UKG' ? 5 : Number(grade) + 5;
  const [y, m, d] = dob.split('-').map(Number);
  let age = sessionStartYear - y;
  if (m > 3 || (m === 3 && d > 31)) age -= 1;
  const text = t(age === 1 ? '{n} year on 31 Mar {year}' : '{n} years on 31 Mar {year}', { n: age, year: sessionStartYear });
  const cls = gradeLabel(grade, t);
  if (age === want) return { ok: true, text: t('{age}: right age for {cls}', { age: text, cls }) };
  return { ok: false, text: t('{age}: {cls} usually starts at {n}. Check the class.', { age: text, cls, n: want }) };
}
