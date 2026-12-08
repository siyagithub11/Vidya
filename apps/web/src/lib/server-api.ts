import 'server-only';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';

const API = process.env.API_URL ?? 'http://localhost:4000';

/** Call the API from a Server Component, passing the user's login cookie along. */
export async function serverApi<T>(path: string): Promise<T> {
  const jar = await cookies();
  const token = jar.get('vidya_token')?.value;
  const res = await fetch(`${API}/api${path}`, {
    headers: token ? { cookie: `vidya_token=${token}` } : {},
    cache: 'no-store',
  });
  if (res.status === 401) redirect('/login');
  // A wrong or deleted id (e.g. an old link to a student) shows the friendly not-found page.
  if (res.status === 404) notFound();
  if (!res.ok) throw new Error(`API ${path} failed: ${res.status}`);
  return res.json() as Promise<T>;
}
