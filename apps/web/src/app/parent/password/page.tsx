import { parentApi, type ParentMe } from '@/lib/parent-api';
import { getT } from '@/lib/i18n/server';
import { TopBar } from '../top-bar';
import { PasswordForm } from './form';

export default async function ParentPasswordPage() {
  const [me, t] = await Promise.all([parentApi<ParentMe>('/me'), getT()]);
  return (
    <>
      <TopBar school={me.school.name} back={me.parent.mustChange ? undefined : '/parent'} backLabel={t('Home')} />
      <main className="flex flex-col gap-4 p-4">
        <h1 className="m-0 font-display text-[24px] font-semibold">{me.parent.mustChange ? t('Set your own password') : t('Change password')}</h1>
        {me.parent.mustChange && <p className="m-0 text-muted">{t('The school gave you a temporary password. Choose your own now; only you will know it.')}</p>}
        <PasswordForm first={me.parent.mustChange} />
      </main>
    </>
  );
}
