import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import { getT } from '@/lib/i18n/server';
import { Banner, Chip, PageHead } from '@/components/ui';
import { DownloadCsv } from '../download-csv';
import { Back, guard, Table } from '../shared';

interface Res { total: number; complete: number; byField: { field: string; missing: number }[]; rows: { studentId: string; name: string; admissionNo: string; cls: string; missing: string[] }[] }

export default async function DataCheck() {
  const t = await getT();
  const { block } = await guard('data-check');
  if (block) return block;
  const d = await serverApi<Res>('/reports/data-check');
  return (
    <>
      <Back />
      <PageHead title={t('Missing details')} sub={t('{done} of {all} students have every detail filled', { done: d.complete, all: d.total })}
        action={<DownloadCsv filename="missing-details" head={[t('Adm. no.'), t('Student'), t('Class'), t('Missing')]} rows={d.rows.map((r) => [r.admissionNo, r.name, r.cls, r.missing.map((x) => t(x)).join('; ')])} />} />
      <div className="flex flex-wrap gap-2">
        {d.byField.map((f) => <Chip key={f.field} tone={f.missing ? 'warning' : 'success'}>{f.missing ? `! ${t('{field}: {n} missing', { field: t(f.field), n: f.missing })}` : `✓ ${t('{field}: all filled', { field: t(f.field) })}`}</Chip>)}
      </div>
      {d.rows.length === 0 ? <Banner tone="success"><b>✓ {t('Every student has all details.')}</b></Banner> : (
        <Table caption={t('Students with missing details')} head={[t('Student'), t('Class'), t('Missing'), '']}>
          {d.rows.map((r) => (
            <tr key={r.studentId}>
              <td><span className="font-semibold">{r.name}</span> <span className="text-[13px] text-muted">{r.admissionNo}</span></td>
              <td>{r.cls}</td><td>{r.missing.map((x) => t(x)).join(', ')}</td>
              <td><Link href={`/students/${r.studentId}`} className="inline-flex min-h-12 items-center font-semibold">{t('Fill in →')}</Link></td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
