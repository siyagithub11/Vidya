import { getT } from '@/lib/i18n/server';
import { Card, PageHead } from '@/components/ui';

// i18n-keys
const when: Record<string, string> = {
  admissions: 'day 8–9',
  fees: 'day 5–7',
  attendance: 'a later phase (teacher app)',
  reports: 'a later phase',
};

export default async function Soon({ params }: { params: Promise<{ area: string }> }) {
  const { area } = await params;
  const t = await getT();
  const title = t(area.charAt(0).toUpperCase() + area.slice(1));
  return (
    <>
      <PageHead title={title} />
      <Card>{t('This part is being built. Planned for {when}.', { when: t(when[area] ?? 'a later phase') })}</Card>
    </>
  );
}
