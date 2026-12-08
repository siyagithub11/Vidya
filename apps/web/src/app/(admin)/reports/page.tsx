import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import { getT } from '@/lib/i18n/server';
import type { Me } from '@/lib/types';
import { NeedsSetup, PageHead } from '@/components/ui';
import { REPORTS } from './shared';

export default async function ReportsHub() {
  const t = await getT();
  const me = await serverApi<Me>('/auth/me');
  if (!me.session) return (<><PageHead title={t('Reports')} /><NeedsSetup what={t('see reports')} t={t} /></>);
  const mine = REPORTS.filter((r) => r.roles.includes(me.user.role));
  return (
    <>
      <PageHead title={t('Reports')} sub={t('Open a report to see it, print it, or download it for Excel.')} />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-4">
        {mine.map((r) => (
          <Link key={r.slug} href={`/reports/${r.slug}`} className="flex min-h-12 flex-col gap-1 rounded-lg border border-border bg-raised p-5 text-ink no-underline hover:border-brand">
            <span className="text-[18px] font-bold text-brand">{t(r.title)} →</span>
            <span className="text-[15px] text-muted">{t(r.what)}</span>
          </Link>
        ))}
      </div>
    </>
  );
}
