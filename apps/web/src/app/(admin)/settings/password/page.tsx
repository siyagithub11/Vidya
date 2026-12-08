import { getT } from '@/lib/i18n/server';
import { PageHead } from '@/components/ui';
import { PasswordForm } from '@/app/parent/password/form';

// Any staff login: change your own password (the owner or office can also reset it from Staff & roles).
export default async function MyPasswordPage() {
  const t = await getT();
  return (
    <div className="flex max-w-lg flex-col gap-4">
      <PageHead title={t('My password')} sub={t('Change your own password. Use at least 8 characters that others cannot guess.')} />
      <PasswordForm first={false} path="/auth/password" after={null} />
    </div>
  );
}
