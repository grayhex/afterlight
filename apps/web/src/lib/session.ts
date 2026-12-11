import { cache } from 'react';
import { cookies } from 'next/headers';
import type { components } from '@/api';

export type Session = components['schemas']['SessionDto'];

export const session = cache(async function session(): Promise<Session | null> {
  const token = (await cookies()).get('token')?.value;
  if (!token) return null;
  const url = process.env.API_INTERNAL_URL || 'http://127.0.0.1:3000';
  const res = await fetch(new URL('/auth/me', url), {
    headers: { cookie: 'token=' + encodeURIComponent(token) },
    cache: 'no-store',
    redirect: 'error',
  });
  if (res.status === 401) return null;
  if (!res.ok) throw new Error('Ошибка проверки сессии');
  return res.json();
});
