import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { AuthenticatedUser } from '@workforce/shared';
import { apiFetch, ApiError } from './api';
import { SESSION_COOKIE } from './constants';

export async function getSessionToken(): Promise<string | undefined> {
  const store = await cookies();
  return store.get(SESSION_COOKIE)?.value;
}

export async function requireUser(): Promise<AuthenticatedUser> {
  const token = await getSessionToken();
  if (!token) {
    redirect('/login');
  }

  try {
    return await apiFetch<AuthenticatedUser>(
      '/api/auth/me',
      {},
      token,
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      redirect('/login');
    }
    throw error;
  }
}
