import { serverApi } from '@/lib/server-api';
import type { Me } from '@/lib/types';
import { getT } from '@/lib/i18n/server';
import { Card, Chip, PageHead } from '@/components/ui';
import { LinkButton } from '@/lib/links';
import { SchoolForm, type School } from './school-form';

interface Session { id: string; name: string; status: 'OPEN' | 'CLOSED'; isCurrent: boolean }

export default async function SchoolPage() {
  const t = await getT();
  const [me, data] = await Promise.all([
    serverApi<Me>('/auth/me'),
    serverApi<{ school: School; sessions: Session[] }>('/school'),
  ]);
  const canEdit = me.user.role === 'OWNER' || me.user.role === 'ADMIN';
  return (
    <>
      <PageHead title={t('School details')} sub={t('Printed on receipts, report cards and TCs')} />
      <SchoolForm school={data.school} canEdit={canEdit} />
      <Card>
        <header className="mb-3 flex flex-wrap items-center gap-3">
          <h2 className="m-0 flex-1 font-display text-[21px] font-semibold">{t('Academic sessions')}</h2>
          {canEdit && <LinkButton href="/new-year">{t('Next school year →')}</LinkButton>}
        </header>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {data.sessions.map((s) => (
            <li key={s.id} className="flex min-h-12 items-center gap-3 border-b border-border last:border-0">
              <span className="flex-1 font-semibold">{s.name}</span>
              {s.isCurrent && <Chip tone="brand">{t('Current')}</Chip>}
              {s.status === 'CLOSED' ? <Chip>{t('Closed · read-only')}</Chip> : <Chip tone="success">✓ {t('Open')}</Chip>}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
