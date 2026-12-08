import { serverApi } from '@/lib/server-api';
import type { Me } from '@/lib/types';
import { NeedsSetup, PageHead } from '@/components/ui';
import { Importer } from './importer';
import { getT } from '@/lib/i18n/server';

export default async function ImportPage() {
  const me = await serverApi<Me>('/auth/me');
  const t = await getT();
  if (!me.session) return (<><PageHead title={t('Import students from Excel')} /><NeedsSetup what={t('import students')} t={t} /></>);
  return <Importer />;
}
