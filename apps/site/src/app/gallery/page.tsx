import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getSite } from '@/lib/site';
import { getLang } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n/core';
import { Icon } from '../_c/icons';
import { PageHero, Wrap } from '../_c/bits';
import { Gallery } from './lightbox';

export async function generateMetadata(): Promise<Metadata> {
  return { title: makeT(await getLang())('Gallery') };
}

export default async function GalleryPage() {
  const [d, lang] = await Promise.all([getSite(), getLang()]);
  if (!d) notFound();
  const t = makeT(lang);
  return (
    <>
      <PageHero eyebrow={t('Life at school')} title={t('Gallery')} sub={t('Moments from classrooms, events and celebrations.')} />
      <section className="py-12">
        <Wrap>
          {d.content.gallery.length === 0 ? (
            <div className="rounded-lg border border-border bg-raised p-10 text-center">
              <Icon name="camera" size={36} className="mx-auto text-muted" />
              <p className="m-0 mt-2 text-muted">{t('Photos will be added soon.')}</p>
            </div>
          ) : <Gallery items={d.content.gallery} />}
        </Wrap>
      </section>
    </>
  );
}
