import { asLang, translateApi } from './i18n/core';

/** Call the API from the browser. Throws ApiError with the server's message (in Hindi when the screen is in Hindi). */
export class ApiError extends Error {
  constructor(message: string, public status: number, public fields: { field: string; message: string }[] = [], public code?: string) {
    super(message);
  }
}

export async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: init?.method ?? (init?.body ? 'POST' : 'GET'),
    headers: init?.body ? { 'content-type': 'application/json' } : undefined,
    body: init?.body ? JSON.stringify(init.body) : undefined,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const lang = asLang(typeof document === 'undefined' ? 'en' : document.documentElement.lang);
    const tr = (m: string) => translateApi(lang, m);
    const msg = typeof data.message === 'string' ? data.message : data.message?.message ?? 'Something went wrong. Please try again.';
    const fields: { field: string; message: string }[] = data.fields ?? data.message?.fields ?? [];
    throw new ApiError(tr(msg), res.status, fields.map((f) => ({ ...f, message: tr(f.message) })), data.code);
  }
  return data as T;
}
