import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { AuthenticatedUser } from '@nawba/shared';
import { apiFetch, ApiError } from './api';
import { SESSION_COOKIE } from './constants';

/**
 * Read the HTTP-only cookie in a server context. Presence is enough
 * for a routing hint, while protected pages must still verify the account.
 */
export async function getSessionToken(): Promise<string | undefined> {
  const store = await cookies();
  return store.get(SESSION_COOKIE)?.value;
}

/**
 * Resolve the current account through the API so revoked tokens do not
 * grant access to a protected layout. Propagate connectivity failures
 * separately from authentication failures.
 */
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
