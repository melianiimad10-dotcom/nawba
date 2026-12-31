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

/** Longest wait before the sign-in page is shown anyway. */
const SESSION_CHECK_TIMEOUT_MS = 3000;

/**
 * Ask the API whether the stored session still works. An expired or revoked
 * cookie must show the sign-in form: redirecting on its mere presence would
 * bounce forever between the form and the protected pages.
 */
export async function hasActiveSession(): Promise<boolean> {
  const token = await getSessionToken();
  if (!token) return false;
  const signal = AbortSignal.timeout(SESSION_CHECK_TIMEOUT_MS);
  return apiFetch('/api/auth/me', { signal }, token).then(
    () => true,
    () => false,
  );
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
