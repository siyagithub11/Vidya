import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import { fmtDate, rs } from '@/lib/money';
import { getLang } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n/core';
import { Chip, PageHead } from '@/components/ui';
import { DownloadCsv } from '../download-csv';
import { Back, Empty, guard, Table } from '../shared';

interface Res { session: string; rows: { studentId: string; name: string; admissionNo: string; cls: string | null; leftOn: string | null; reason: string | null; tcNo: string | null; tcIssuedOn: string | null; tcDuesPaise: number }[] }

export default async function Left() {
  const lang = await getLang();
  const t = makeT(lang);
  const { block } = await guard('left');
  if (block) return block;
  const d = await serverApi<Res>('/reports/left');
  const head = [t('Adm. no.'), t('Student'), t('Last class'), t('Left on'), t('Reason'), t('TC no.'), t('TC issued on'), t('Dues at TC (₹)')];
  return (
    <>
      <Back />
      <PageHead title={t('Left school & TCs')} sub={t('Session {session} · {n} students left', { session: d.session, n: d.rows.length })}
        action={<DownloadCsv filename="left-school" head={head} rows={d.rows.map((r) => [r.admissionNo, r.name, r.cls ?? '', r.leftOn ?? '', r.reason ?? '', r.tcNo ?? '', r.tcIssuedOn ?? '', r.tcDuesPaise ? (r.tcDuesPaise / 100).toFixed(2) : ''])} />} />
      {d.rows.length === 0 ? <Empty>{t('No student has left this session.')}</Empty> : (
        <Table caption={t('Students who left')} head={[t('Student'), t('Last class'), t('Left on'), t('Reason'), 'TC']}>
          {d.rows.map((r) => (
            <tr key={r.studentId}>
              <td><Link href={`/students/${r.studentId}`} className="font-semibold">{r.name}</Link> <span className="text-[13px] text-muted">{r.admissionNo}</span></td>
              <td>{r.cls ?? '—'}</td><td className="whitespace-nowrap">{fmtDate(r.leftOn, lang)}</td><td>{r.reason ?? '—'}</td>
              <td>
                {r.tcNo ? <Link href={`/students/${r.studentId}/tc`}>{r.tcNo}</Link> : <Chip tone="neutral">{t('No TC yet')}</Chip>}
                {r.tcDuesPaise > 0 && <> <Chip tone="warning">! {t('{amount} due at TC', { amount: rs(r.tcDuesPaise) })}</Chip></>}
              </td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
