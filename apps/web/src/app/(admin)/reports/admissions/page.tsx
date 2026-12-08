import { serverApi } from '@/lib/server-api';
import { getT } from '@/lib/i18n/server';
import type { T } from '@/lib/i18n/core';
import { PageHead } from '@/components/ui';
import { DownloadCsv } from '../download-csv';
import { Back, Empty, guard, Table } from '../shared';

// Source names and "Class 3" come from the API in English; show them in the screen language.
const nameOf = (t: T, n: string) => { const m = n.match(/^Class (.+)$/); return m ? t('Class {n}', { n: m[1] }) : t(n); };
interface R { name: string; ENQUIRY: number; VISIT: number; FORM: number; ADMITTED: number; NOT_JOINING: number; total: number; joinedPct: number | null }
interface Res { session: string; bySource: R[]; byClass: R[] }
// i18n-keys
const COLS = ['Enquiry', 'Visited', 'Form filled', 'Joined', 'Not joining', 'Total', 'Joined %'];

const vals = (r: R) => [r.ENQUIRY, r.VISIT, r.FORM, r.ADMITTED, r.NOT_JOINING, r.total, r.joinedPct == null ? '—' : r.joinedPct + '%'];

function Block({ title, first, rows, t }: { title: string; first: string; rows: R[]; t: T }) {
  return (
    <>
      <h2 className="m-0 text-[20px]">{title}</h2>
      <Table caption={title} head={[first, ...COLS.map((c) => t(c))]}>
        {rows.map((r) => <tr key={r.name}><td className="font-semibold">{nameOf(t, r.name)}</td>{vals(r).map((v, i) => <td key={i} className="tabular-nums">{v}</td>)}</tr>)}
      </Table>
    </>
  );
}

export default async function Admissions() {
  const t = await getT();
  const { block } = await guard('admissions');
  if (block) return block;
  const d = await serverApi<Res>('/reports/admissions');
  const csv = [...d.bySource.map((r) => [t('Source'), nameOf(t, r.name), ...vals(r)]), ...d.byClass.map((r) => [t('Class'), nameOf(t, r.name), ...vals(r)])];
  return (
    <>
      <Back />
      <PageHead title={t('Admissions')} sub={t('Session {name}', { name: d.session })} action={<DownloadCsv filename="admissions" head={[t('Group'), t('Name'), ...COLS.map((c) => t(c))]} rows={csv} />} />
      {d.bySource.length === 0 ? <Empty>{t('No enquiries this session yet.')}</Empty> : (
        <>
          <Block title={t('How families heard of us')} first={t('Source')} rows={d.bySource} t={t} />
          <Block title={t('By class')} first={t('Class')} rows={d.byClass} t={t} />
        </>
      )}
    </>
  );
}
