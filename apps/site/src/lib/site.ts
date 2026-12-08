import 'server-only';
import { cache } from 'react';
import { getPublicSite, type PublicSite } from '@vidya/db/site-server';
import { db } from './db';

export type SiteData = PublicSite;

/** The website's data, read once per page view. Saving in Vidya → Settings → School website shows on the next view. */
export const getSite = cache(async (): Promise<SiteData | null> => {
  try {
    return await getPublicSite(db);
  } catch (e) {
    console.error('website: could not read the school', e);
    return null;
  }
});

export const img = (id: string) => `/api/site/img/${id}`;

/** wa.me link: 10-digit Indian number → 91XXXXXXXXXX. */
export function waLink(n: string, text?: string) {
  const d = n.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
  if (!/^\d{10}$/.test(d)) return null;
  return `https://wa.me/91${d}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}
export const telLink = (n: string) => (n.replace(/\D/g, '').length >= 10 ? `tel:${n.replace(/[^\d+]/g, '')}` : null);

/** Where staff log in (the Vidya app). */
export const staffUrl = () => (process.env.STAFF_URL ?? 'http://localhost:3000').replace(/\/$/, '') + '/login';
