import 'server-only';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';

const API = process.env.API_URL ?? 'http://localhost:4000';

/** Call the parent API from a Server Component with the parent's login cookie. */
export async function parentApi<T>(path: string): Promise<T> {
  const token = (await cookies()).get('vidya_parent')?.value;
  const res = await fetch(`${API}/api/parent${path}`, { headers: token ? { cookie: `vidya_parent=${token}` } : {}, cache: 'no-store' });
  if (res.status === 401) redirect('/parent/login');
  if (res.status === 403) {
    const body = await res.json().catch(() => ({}));
    if (body.code === 'MUST_CHANGE' || body.message?.code === 'MUST_CHANGE') redirect('/parent/password');
  }
  if (res.status === 404) notFound();
  if (!res.ok) throw new Error(`API /parent${path} failed: ${res.status}`);
  return res.json() as Promise<T>;
}

export interface ParentMe {
  parent: { phone: string; lang: string; mustChange: boolean };
  school: { name: string; phone: string | null; city: string | null; address: string | null };
  children: { id: string; name: string; admissionNo: string; cls: string | null; today: { closed: string | null; status: Mark | null }; dues: { totalPaise: number; overdue: boolean } }[];
}
export type Mark = 'PRESENT' | 'ABSENT' | 'LATE' | 'LEAVE';
