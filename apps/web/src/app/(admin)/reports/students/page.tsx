import Link from 'next/link';
import { serverApi } from '@/lib/server-api';
import { fmtDate } from '@/lib/money';
import { getLang } from '@/lib/i18n/server';
import { makeT } from '@/lib/i18n/core';
import { PageHead } from '@/components/ui';
import { DownloadCsv } from '../download-csv';
import { Back, Empty, guard, Table } from '../shared';

interface Row { id: string; admissionNo: string; name: string; dob: string | null; gender: string | null; guardianName: string | null; guardianPhone: string | null; address: string | null; rte: boolean; transport: boolean; admittedOn: string | null; cls: string; rollNo: number | null }
// i18n-keys
const g = (x: string | null) => (x === 'MALE' ? 'Boy' : x === 'FEMALE' ? 'Girl' : x ? 'Other' : '');

export default async function StudentRegister({ searchParams }: { searchParams: Promise<{ classId?: string }> }) {
  const sp = await searchParams;
  const lang = await getLang();
  const t = makeT(lang);
  const { block } = await guard('students');
  if (block) return block;
  const [{ classes }, d] = await Promise.all([
    serverApi<{ classes: { id: string; name: string }[] }>('/school/classes'),
    serverApi<{ session: string; rows: Row[] }>('/reports/students' + (sp.classId ? `?classId=${sp.classId}` : '')),
  ]);
  const gt = (x: string | null) => (g(x) ? t(g(x)) : '');
  const head = [t('Class'), t('Roll'), t('Adm. no.'), t('Student'), t('Gender'), t('Date of birth'), t('Parent'), t('Phone'), t('Address'), 'RTE', t('Bus'), t('Joined on')];
  const rows = d.rows.map((r) => [r.cls, r.rollNo ?? '', r.admissionNo, r.name, gt(r.gender), r.dob ?? '', r.guardianName ?? '', r.guardianPhone ?? '', r.address ?? '', r.rte ? t('Yes') : '', r.transport ? t('Yes') : '', r.admittedOn ?? '']);
  return (
    <>
      <Back />
      <PageHead title={t('Student register')} sub={t('Session {session} · {n} students', { session: d.session, n: d.rows.length })} action={<DownloadCsv filename="student-register" head={head} rows={rows} />} />
      <form action="/reports/students" className="flex flex-wrap items-end gap-3 print:hidden">
        <label className="flex flex-col gap-1 font-semibold">{t('Class')}
          <select name="classId" defaultValue={sp.classId ?? ''} className="min-h-12 rounded-md border border-border-strong bg-raised px-3">
            <option value="">{t('All classes')}</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <button className="min-h-12 rounded-md border border-border-strong bg-raised px-4 font-semibold">{t('Show')}</button>
      </form>
      {d.rows.length === 0 ? <Empty>{t('No students here.')}</Empty> : (
        <Table caption={t('Student register')} head={[t('Class'), t('Roll'), t('Adm. no.'), t('Student'), t('Gender'), t('DOB'), t('Parent'), t('Phone'), t('Address')]}>
          {d.rows.map((r) => (
            <tr key={r.id}>
              <td>{r.cls}</td><td className="tabular-nums">{r.rollNo ?? '—'}</td><td>{r.admissionNo}</td>
              <td><Link href={`/students/${r.id}`} className="font-semibold">{r.name}</Link>{r.rte && <span className="ml-1 text-[13px] text-muted">(RTE)</span>}</td>
              <td>{gt(r.gender) || '—'}</td><td className="whitespace-nowrap">{r.dob ? fmtDate(r.dob, lang) : '—'}</td><td>{r.guardianName ?? '—'}</td>
              <td className="tabular-nums">{r.guardianPhone ?? '—'}</td><td className="max-w-64">{r.address ?? '—'}</td>
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}
