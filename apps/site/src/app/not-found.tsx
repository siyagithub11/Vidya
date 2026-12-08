import Link from 'next/link';
import { getLang } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n/core';

export default async function NotFound() {
  const t = makeT(await getLang());
  return (
    <section className="mx-auto flex min-h-[50vh] max-w-md flex-col justify-center gap-3 px-4 py-16 text-center">
      <h1 className="m-0 font-display text-[28px] font-bold">{t('Page not found')}</h1>
      <p className="m-0 text-muted">{t('This page does not exist on the school website.')}</p>
      <Link href="/" className="font-semibold text-brand">{t('Go to the home page →')}</Link>
    </section>
  );
}
