import Link from 'next/link';
import { getT } from '@/lib/i18n/server';

// A child or receipt that is not this parent's (or an old link) lands here, with a way back to the parent home.
export default async function ParentNotFound() {
  const t = await getT();
  return (
    <main className="flex min-h-dvh flex-col justify-center gap-3 px-4">
      <h1 className="m-0 text-[24px] font-bold">{t('We could not find that')}</h1>
      <p className="m-0 text-[15px] text-muted">{t('If this is wrong, ask the school office to check the parent phone on your child’s record.')}</p>
      <Link href="/parent" className="min-h-12 content-center font-semibold text-brand">{t('Go to Home →')}</Link>
    </main>
  );
}
