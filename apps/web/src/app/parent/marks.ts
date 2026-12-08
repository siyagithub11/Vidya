import type { Mark } from '@/lib/parent-api';

/** Words and look of each attendance mark (English keys; show with t()). Never colour alone: there is a symbol and a word. */
// i18n-keys
export const markWord: Record<Mark, string> = { PRESENT: 'Present', ABSENT: 'Absent', LATE: 'Late', LEAVE: 'Absent – informed' };

export const markSign: Record<Mark, string> = { PRESENT: '✓', ABSENT: '✗', LATE: '◷', LEAVE: 'i' };
export const markTone: Record<Mark, 'success' | 'danger' | 'warning' | 'info'> = { PRESENT: 'success', ABSENT: 'danger', LATE: 'warning', LEAVE: 'info' };
