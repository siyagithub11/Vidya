import Link from 'next/link';
import type { ReactNode } from 'react';
import { serverApi } from '@/lib/server-api';
import { getT } from '@/lib/i18n/server';
import type { Me, Role } from '@/lib/types';
import { Card, NeedsSetup, PageHead } from '@/components/ui';

/** Which roles may open each report (owner always). Mirrors the API's @Roles. Show title/what with t(). */
// i18n-keys
export const REPORTS: { slug: string; title: string; what: string; roles: Role[] }[] = [
  { slug: 'strength', title: 'Class strength', what: 'Students per class: boys, girls, RTE, bus, new this session.', roles: ['OWNER', 'ADMIN'] },
  { slug: 'students', title: 'Student register', what: 'Every active student with parent, phone, DOB and address.', roles: ['OWNER', 'ADMIN'] },
  { slug: 'collection', title: 'Fee collection', what: 'Receipts between two dates, totals by mode and by day.', roles: ['OWNER', 'ADMIN', 'ACCOUNTANT'] },
  { slug: 'register', title: 'Attendance register', what: 'One class, one month — like the paper register.', roles: ['OWNER', 'ADMIN'] },
  { slug: `data-check`, title: 'Missing details', what: 'Students whose DOB, gender, parent or address is missing (needed for UDISE+ and TC).', roles: ['OWNER', 'ADMIN'] },
  { slug: 'left', title: 'Left school & TCs', what: 'Students who left this session, with TC numbers.', roles: ['OWNER', 'ADMIN'] },
  { slug: 'admissions', title: 'Admissions', what: 'Enquiries by source and class, and how many joined.', roles: ['OWNER', 'ADMIN'] },
];

/** Loads "me", checks session + role. Returns the page body or null when allowed. */
export async function guard(slug: string): Promise<{ me: Me; block: ReactNode | null }> {
  const [me, t] = await Promise.all([serverApi<Me>('/auth/me'), getT()]);
  const r = REPORTS.find((x) => x.slug === slug)!;
  if (!me.session) return { me, block: <><PageHead title={t(r.title)} /><NeedsSetup what={t('see reports')} t={t} /></> };
  if (!r.roles.includes(me.user.role)) return { me, block: <><Back /><PageHead title={t(r.title)} /><Card><p className="m-0">{t('This report is for the owner and the office.')}</p></Card></> };
  return { me, block: null };
}

export async function Back() {
  const t = await getT();
  return <Link href="/reports" className="min-h-12 content-center self-start print:hidden">← {t('Reports')}</Link>;
}

/** A plain table in the house style. */
export function Table({ caption, head, children, foot }: { caption: string; head: ReactNode[]; children: ReactNode; foot?: ReactNode }) {
  return (
    <section className="overflow-x-auto rounded-lg border border-border bg-raised">
      <table className="w-full border-collapse">
        <caption className="sr-only">{caption}</caption>
        <thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
        {foot && <tfoot className="font-bold">{foot}</tfoot>}
      </table>
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <Card><p className="m-0">{children}</p></Card>;
}
