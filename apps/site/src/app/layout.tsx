import type { Metadata } from 'next';
import type { CSSProperties, ReactNode } from 'react';
import './globals.css';
import { I18nProvider } from '@/lib/i18n/client';
import { SITE_THEMES } from '@vidya/db/site';
import { getSite } from '@/lib/site';
import { getLang } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n/core';
import { Header } from './_c/header';
import { Footer } from './_c/footer';
import { ActionBar } from './_c/action-bar';

// Always read the latest website content (changes in Vidya show on the next page view).
export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const d = await getSite();
  if (!d) return { title: 'School' };
  const place = [d.school.city, d.school.state].filter(Boolean).join(', ');
  return {
    title: { default: `${d.school.name}${place ? ` · ${place}` : ''}`, template: `%s · ${d.school.name}` },
    description: d.content.intro.slice(0, 160),
    openGraph: { title: d.school.name, description: d.content.intro.slice(0, 160), type: 'website', ...(d.content.heroImage ? { images: [`/api/site/img/${d.content.heroImage}`] } : {}) },
  };
}

function Shell({ lang, children }: { lang: 'en' | 'hi'; children: ReactNode }) {
  return (
    <html lang={lang}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@500;600;700&family=Mukta:wght@400;500;600;700&display=swap" />
      </head>
      <body><I18nProvider lang={lang}>{children}</I18nProvider></body>
    </html>
  );
}

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const [d, lang] = await Promise.all([getSite(), getLang()]);
  const t = makeT(lang);
  if (!d) {
    return (
      <Shell lang={lang}><main className="flex min-h-dvh items-center justify-center p-6 text-center">
        <div><p className="font-display text-[26px] font-bold">{t('This website is being set up.')}</p><p className="text-muted">{t('Please check again in a little while.')}</p></div>
      </main></Shell>
    );
  }
  const th = SITE_THEMES[d.content.theme] ?? SITE_THEMES.teal;
  const style = { '--brand': th.brand, '--brand-hover': th.hover, '--brand-soft': th.soft, '--site-deep': th.deep } as CSSProperties;
  const a = d.content.admissions;
  const ribbon = a.open && d.enquiryOpen ? t('Admissions open{session}. Enquire now', { session: a.session ? ` · ${a.session}` : '' }) : null;
  const place = [d.school.board, d.school.city].filter(Boolean).join(' · ');
  const ld = {
    '@context': 'https://schema.org', '@type': 'School', name: d.school.name, description: d.content.intro,
    address: d.content.contact.address || undefined, telephone: d.content.contact.phone || undefined, email: d.content.contact.email || undefined,
  };
  return (
    <Shell lang={lang}><div style={style} className="flex min-h-dvh flex-col bg-surface text-ink">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-raised focus:p-3">{t('Skip to content')}</a>
      <Header name={d.school.name} place={place} logo={d.content.logo} ribbon={ribbon} />
      <main id="main" className="flex-1">{children}</main>
      <Footer d={d} t={t} />
      <ActionBar phone={d.content.contact.phone} whatsapp={d.content.contact.whatsapp} school={d.school.name} t={t} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />
    </div></Shell>
  );
}
