// Fee status a class teacher sees (no amounts). English keys; show with t().
// i18n-keys
export const feeWord = { clear: 'Fees clear', due: 'Fees due', overdue: 'Fees overdue' } as const;

export const feeTone = { clear: 'success', due: 'warning', overdue: 'danger' } as const;
export type FeeState = keyof typeof feeWord;
