'use client';
import { useState } from 'react';
import { Button, Card } from '@/components/ui';
import { StudentForm } from '@/components/student-form';
import type { StudentDetail } from './page';
import { useLang, useT } from '@/lib/i18n/client';
import { locale } from '@/lib/money';

// i18n-keys
const gender = { MALE: 'Boy', FEMALE: 'Girl', OTHER: 'Other' };

export function ProfileDetails({
  student: s,
  classes,
  currentClassId,
  canEdit,
  classLocked,
}: {
  student: StudentDetail;
  classes: { id: string; name: string }[];
  currentClassId: string;
  canEdit: boolean;
  classLocked?: string;
}) {
  const [editing, setEditing] = useState(false);
  const t = useT();
  const lang = useLang();
  const rows: [string, string][] = [
    [t('Date of birth'), s.dob ? new Date(s.dob).toLocaleDateString(locale(lang), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '—'],
    [t('Gender'), s.gender ? t(gender[s.gender]) : '—'],
    [t('Parent / guardian'), s.guardianName ?? '—'],
    [t('Parent mobile'), s.guardianPhone ?? '—'],
    [t('Address'), s.address ?? '—'],
    [t('Seat'), s.rte ? t('RTE (25% quota)') : t('General')],
    [t('School bus'), s.transport ? t('Yes') : t('No')],
  ];
  return (
    <Card>
      <div className="mb-3 flex items-center gap-3">
        <h2 className="m-0 flex-1 font-display text-[21px] font-semibold">{t('Details')}</h2>
        {canEdit && !editing && <Button variant="secondary" onClick={() => setEditing(true)}>{t('Edit details')}</Button>}
      </div>
      {editing ? (
        <StudentForm
          studentId={s.id}
          classes={classes}
          classLocked={classLocked}
          onDone={() => setEditing(false)}
          initial={{
            name: s.name,
            admissionNo: s.admissionNo,
            classSectionId: currentClassId,
            dob: s.dob ? s.dob.slice(0, 10) : '',
            gender: s.gender ?? '',
            guardianName: s.guardianName ?? '',
            guardianPhone: s.guardianPhone ?? '',
            address: s.address ?? '',
            rte: s.rte,
            transport: s.transport,
          }}
        />
      ) : (
        <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-x-6 gap-y-3">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt className="text-[13px] text-muted">{k}</dt>
              <dd className="m-0 text-[15px] font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  );
}
