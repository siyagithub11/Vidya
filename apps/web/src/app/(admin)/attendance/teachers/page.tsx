import { serverApi } from '@/lib/server-api';
import { Card, NeedsSetup, PageHead } from '@/components/ui';
import type { Me } from '@/lib/types';
import { getT } from '@/lib/i18n/server';
import { TeacherPicker } from './picker';

interface Classes { session: { name: string; status: 'OPEN' | 'CLOSED' } | null; classes: { id: string; name: string; students: number; classTeacher: { id: string; name: string } | null }[] }
interface Staff { id: string; name: string; role: string; active: boolean }

export default async function ClassTeachers() {
  const [me, t] = await Promise.all([serverApi<Me>('/auth/me'), getT()]);
  if (me.user.role !== 'OWNER' && me.user.role !== 'ADMIN') return (<><PageHead title={t('Class teachers')} /><Card><p className="m-0">{t('Only the owner and the office can change this.')}</p></Card></>);
  const [c, staff] = await Promise.all([serverApi<Classes>('/school/classes'), serverApi<Staff[]>('/staff')]);
  if (!c.session) return (<><PageHead title={t('Class teachers')} /><NeedsSetup what={t('set class teachers')} t={t} /></>);
  const people = staff.filter((s) => s.active && (s.role === 'TEACHER' || s.role === 'ADMIN')).map((s) => ({ id: s.id, name: s.name, role: s.role }));
  return (
    <>
      <PageHead title={t('Class teachers')} sub={t('Session {name} · the class teacher takes attendance for the class', { name: c.session.name })} />
      <TeacherPicker classes={c.classes} people={people} closed={c.session.status === 'CLOSED'} canEdit={me.user.role === 'OWNER' || me.user.role === 'ADMIN'} />
    </>
  );
}
