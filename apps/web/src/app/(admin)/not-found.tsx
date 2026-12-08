import { Card } from '@/components/ui';
import { LinkButton } from '@/lib/links';
import { getT } from '@/lib/i18n/server';

// Wrong or old link, e.g. a student or receipt that does not exist in this school.
export default async function AdminNotFound() {
  const t = await getT();
  return (
    <Card className="mx-auto mt-6 flex max-w-lg flex-col gap-3">
      <h1 className="m-0 text-[22px] font-bold">{t('We could not find that')}</h1>
      <p className="m-0 text-[15px] text-muted">{t('The link may be old, or the record may belong to another school. Search for it again from the list.')}</p>
      <div className="flex flex-wrap gap-3">
        <LinkButton href="/home" variant="primary">{t('Go to Home')}</LinkButton>
        <LinkButton href="/students">{t('Students')}</LinkButton>
      </div>
    </Card>
  );
}
