import type { Metadata } from 'next';
import { getLang } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n/core';
import { PageHero, Wrap } from '../_c/bits';
import { TcForm } from './tc-form';

export async function generateMetadata(): Promise<Metadata> {
  return { title: makeT(await getLang())('Verify a TC') };
}

export default async function VerifyTcPage() {
  const t = makeT(await getLang());
  return (
    <>
      <PageHero eyebrow={t('For schools')} title={t('Verify a transfer certificate')} sub={t('Enter the TC number and the student’s first name to check that the TC was issued by this school.')} />
      <section className="py-12"><Wrap className="max-w-[860px]"><TcForm /></Wrap></section>
    </>
  );
}
