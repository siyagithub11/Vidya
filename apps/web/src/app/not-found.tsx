import Link from 'next/link';
import { getT } from '@/lib/i18n/server';

export default async function NotFound() {
  const t = await getT();
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-3 px-4">
      <h1 className="m-0 text-[24px] font-bold">{t('Page not found')}</h1>
      <p className="m-0 text-[15px] text-muted">{t('This address does not exist in Vidya.')}</p>
      <Link href="/home" className="font-semibold text-brand">{t('Go to Home →')}</Link>
    </main>
  );
}
