import { Card } from '@/components/ui';
import type { T } from '@/lib/i18n/core';

/** Accountants do not use attendance (design: roles table). */
export function NotForRole({ t }: { t: T }) {
  return <Card><p className="m-0">{t('Attendance is for teachers and the office. Ask the owner if you need to see it.')}</p></Card>;
}
