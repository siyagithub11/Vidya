import type { SiteContent } from '@vidya/db/site';
import { serverApi } from '@/lib/server-api';
import type { Me } from '@/lib/types';
import { getT } from '@/lib/i18n/server';
import { Card, PageHead } from '@/components/ui';
import { WebsiteEditor } from './editor';

export interface SiteAdmin { content: SiteContent; school: { name: string }; images: { id: string; width: number; height: number }[]; isSite: boolean; saved: boolean }

export default async function WebsitePage() {
  const t = await getT();
  const me = await serverApi<Me>('/auth/me');
  if (me.user.role !== 'OWNER' && me.user.role !== 'ADMIN') {
    return <Card><p className="m-0">{t('Only the owner or the office admin can change the school website.')}</p></Card>;
  }
  const data = await serverApi<SiteAdmin>('/site/admin');
  return (
    <>
      <PageHead title={t('School website')} sub={t('What parents see on the public website. Changes show as soon as you save.')}
        action={data.isSite ? <a href={process.env.SITE_URL ?? 'http://localhost:3001'} target="_blank" rel="noopener" className="inline-flex min-h-12 items-center rounded-md border border-border-strong bg-raised px-5 font-semibold text-brand no-underline hover:bg-brand-soft">{t('Open the website ↗')}</a> : undefined} />
      <WebsiteEditor initial={data.content} saved={data.saved} isSite={data.isSite} />
    </>
  );
}
