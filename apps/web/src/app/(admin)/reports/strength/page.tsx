import { serverApi } from '@/lib/server-api';
import { getT } from '@/lib/i18n/server';
import { PageHead } from '@/components/ui';
import { DownloadCsv } from '../download-csv';
import { Back, guard, Table } from '../shared';

interface R { cls: string; teacher: string | null; total: number; boys: number; girls: number; notSaid: number; rte: number; bus: number; newThisSession: number }
interface Res { session: string; rows: R[]; total: Omit<R, 'cls' | 'teacher'>; leftThisSession: number }

export default async function Strength() {
  const t = await getT();
  const { block } = await guard('strength');
  if (block) return block;
  const d = await serverApi<Res>('/reports/strength');
  const head = [t('Class'), t('Class teacher'), t('Total'), t('Boys'), t('Girls'), t('Not said'), 'RTE', t('Bus'), t('New this session')];
  const line = (r: Omit<R, 'cls' | 'teacher'>) => [r.total, r.boys, r.girls, r.notSaid, r.rte, r.bus, r.newThisSession];
  return (
    <>
      <Back />
      <PageHead title={t('Class strength')} sub={t('Session {session} · {n} students now · {left} left this session', { session: d.session, n: d.total.total, left: d.leftThisSession })}
        action={<DownloadCsv filename="class-strength" head={head} rows={[...d.rows.map((r) => [r.cls, r.teacher ?? '', ...line(r)]), [t('Total'), '', ...line(d.total)]]} />} />
      <Table caption={t('Students per class')} head={head}
        foot={<tr><td>{t('Total')}</td><td />{line(d.total).map((v, i) => <td key={i} className="tabular-nums">{v}</td>)}</tr>}>
        {d.rows.map((r) => (
          <tr key={r.cls}><td className="font-semibold">{r.cls}</td><td>{r.teacher ?? <span className="text-muted">{t('Not set')}</span>}</td>{line(r).map((v, i) => <td key={i} className="tabular-nums">{v}</td>)}</tr>
        ))}
      </Table>
    </>
  );
}
