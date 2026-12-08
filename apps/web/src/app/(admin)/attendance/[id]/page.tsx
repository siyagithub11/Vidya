import { serverApi } from '@/lib/server-api';
import type { Me } from '@/lib/types';
import { getLang, getT } from '@/lib/i18n/server';
import { PageHead } from '@/components/ui';
import { NotForRole } from '../not-for-role';
import { dayLabel, type ClassDay } from '../types';
import { Marker } from './marker';

export default async function TakeAttendance({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ date?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : undefined;
  const [me, t, lang] = await Promise.all([serverApi<Me>('/auth/me'), getT(), getLang()]);
  if (me.user.role === 'ACCOUNTANT') return (<><PageHead title={t('Attendance')} /><NotForRole t={t} /></>);
  const d = await serverApi<ClassDay>(`/attendance/classes/${id}` + (date ? `?date=${date}` : ''));
  return <Marker key={`${d.section.id}-${d.date}-${d.day?.version ?? 'new'}`} d={d} title={dayLabel(d.date, lang)} />;
}
