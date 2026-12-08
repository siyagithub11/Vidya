export type Role = 'OWNER' | 'ADMIN' | 'ACCOUNTANT' | 'TEACHER';

export interface Me {
  user: { id: string; name: string; phone: string; role: Role; lang: 'en' | 'hi' };
  school: { id: string; name: string; setupDone: boolean };
  session: { id: string; name: string; status: 'OPEN' | 'CLOSED' } | null;
}

/** English names; show with t(roleLabel[role]). */
// i18n-keys
export const roleLabel: Record<Role, string> = {
  OWNER: 'Owner',
  ADMIN: 'Office / Admin',
  ACCOUNTANT: 'Accountant',
  TEACHER: 'Teacher',
};
