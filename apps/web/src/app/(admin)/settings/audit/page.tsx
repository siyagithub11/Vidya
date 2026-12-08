import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import { getLang } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n/core';
import { locale } from '@/lib/money';
import { PageHead } from '@/components/ui';

interface Row {
  id: string;
  action: string;
  summary: string;
  ip: string | null;
  at: string;
  actor: { name: string; role: string } | null;
}

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ cursor?: string }> }) {
  const { cursor } = await searchParams;
  const lang = await getLang();
  const t = makeT(lang);
  const data = await serverApi<{ items: Row[]; nextCursor: string | null }>(`/audit?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
  return (
    <>
      <PageHead title={t('Audit log')} sub={t('Who changed what, and when. Entries cannot be edited or deleted.')} />
      <section className="overflow-x-auto rounded-lg border border-border bg-raised">
        <table className="w-full border-collapse">
          <thead>
            <tr><th>{t('When')}</th><th>{t('Who')}</th><th>{t('What happened')}</th><th>{t('Type')}</th></tr>
          </thead>
          <tbody>
            {data.items.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap text-muted">{new Date(r.at).toLocaleString(locale(lang), { dateStyle: 'medium', timeStyle: 'short' })}</td>
                <td className="whitespace-nowrap">{r.actor?.name ?? t('System')}</td>
                <td>{r.summary}</td>
                <td className="whitespace-nowrap text-[13px] text-muted">{r.action}</td>
              </tr>
            ))}
            {data.items.length === 0 && (
              <tr><td colSpan={4} className="text-center text-muted">{t('Nothing recorded yet')}</td></tr>
            )}
          </tbody>
        </table>
      </section>
      <div className="flex gap-4">
        {cursor && <Link href="/settings/audit" className="min-h-12 content-center">{t('Newest')}</Link>}
        {data.nextCursor && <Link href={`/settings/audit?cursor=${data.nextCursor}`} className="min-h-12 content-center">{t('Older entries →')}</Link>}
      </div>
    </>
  );
}
