import { redirect } from 'next/navigation';
import { serverApi } from '@/lib/server-api';
import type { Me } from '@/lib/types';
import { Wizard, type SetupData } from './wizard';

export default async function SetupPage() {
  const me = await serverApi<Me>('/auth/me');
  if (me.user.role !== 'OWNER' && me.user.role !== 'ADMIN') redirect('/home');
  const data = await serverApi<SetupData>('/setup');
  return <Wizard initial={data} />;
}
