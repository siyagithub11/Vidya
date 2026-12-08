import { serverApi } from '@/lib/server-api';
import { Card, NeedsSetup, PageHead } from '@/components/ui';
import type { Me } from '@/lib/types';
import { getT } from '@/lib/i18n/server';
import { HolidayList } from './holiday-list';

export interface Holidays { session: { name: string; startsOn: string; endsOn: string; status: 'OPEN' | 'CLOSED' }; holidays: { id: string; date: string; name: string }[] }

export default async function HolidaysPage() {
  const [me, t] = await Promise.all([serverApi<Me>('/auth/me'), getT()]);
  if (me.user.role !== 'OWNER' && me.user.role !== 'ADMIN') return (<><PageHead title={t('Holidays')} /><Card><p className="m-0">{t('Only the owner and the office can change this.')}</p></Card></>);
  if (!me.session) return (<><PageHead title={t('Holidays')} /><NeedsSetup what={t('add holidays')} t={t} /></>);
  const h = await serverApi<Holidays>('/attendance/holidays');
  return (
    <>
      <PageHead title={t('Holidays')} sub={t('Session {name} · Sundays are always closed. No attendance is taken on these days.', { name: h.session.name })} />
      <HolidayList data={h} canEdit={me.user.role === 'OWNER' || me.user.role === 'ADMIN'} />
    </>
  );
}
