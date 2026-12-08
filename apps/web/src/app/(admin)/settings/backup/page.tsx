import { serverApi } from '@/lib/server-api';
import type { Me } from '@/lib/types';
import { getT } from '@/lib/i18n/server';
import { Banner, Card, PageHead } from '@/components/ui';

// i18n-keys
const PARTS = [
  { part: 'students', label: 'Students', hint: 'Every student, class, parent, phone, address, TC, and class history.' },
  { part: 'bills', label: 'Fee bills', hint: 'Every bill: month, amount, paid, balance, fee heads.' },
  { part: 'payments', label: 'Receipts', hint: 'Every receipt with date, amount, mode and who took it, cancelled ones too.' },
  { part: 'attendance', label: 'Attendance', hint: 'Every mark: date, class, student, present or absent.' },
  { part: 'staff', label: 'Staff', hint: 'Names, phones and roles (no passwords).' },
  { part: 'admissions', label: 'Admissions', hint: 'Every enquiry and its status.' },
];

export default async function BackupPage() {
  const [me, t] = await Promise.all([serverApi<Me>('/auth/me'), getT()]);
  if (me.user.role !== 'OWNER') return (<><PageHead title={t('Backup')} /><Card><p className="m-0">{t('Only the school owner can download the school’s data.')}</p></Card></>);
  const btn = 'inline-flex min-h-12 items-center rounded-md border border-border-strong bg-raised px-4 font-semibold text-brand no-underline hover:bg-brand-soft';
  return (
    <>
      <PageHead title={t('Backup')} sub={t('Keep your own copy of the school’s data. Download once a month and keep it on a pen drive or Google Drive.')} />
      <Banner tone="info">{t('The database also keeps its own daily backup. This copy is yours, so the school’s data is never only in one place.')}</Banner>
      <Card className="flex flex-col gap-3">
        <h2 className="m-0 font-display text-[21px] font-semibold">{t('Open in Excel')}</h2>
        <ul className="m-0 flex list-none flex-col p-0">
          {PARTS.map((p) => (
            <li key={p.part} className="flex flex-wrap items-center gap-3 border-b border-border py-3 last:border-0">
              <span className="min-w-0 flex-1"><b>{t(p.label)}</b><span className="block text-[14px] text-muted">{t(p.hint)}</span></span>
              <a href={`/api/backup/${p.part}.csv`} download className={btn}>{t('Download (Excel)')}</a>
            </li>
          ))}
        </ul>
      </Card>
      <Card className="flex flex-col gap-3">
        <h2 className="m-0 font-display text-[21px] font-semibold">{t('Full backup (for restoring)')}</h2>
        <p className="m-0 text-[15px]">{t('Everything in one file, so the school’s data can be put back by a developer if it is ever needed. Not for opening in Excel. Keep it safe: it has every student’s and parent’s details.')}</p>
        <a href="/api/backup/full.json" download className={`${btn} self-start`}>{t('Download full backup')}</a>
      </Card>
      <p className="m-0 text-[13px] text-muted">{t('Every download is kept in the audit log.')}</p>
    </>
  );
}
