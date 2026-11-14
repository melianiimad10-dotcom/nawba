import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { apiFetch } from '@/lib/api';
import { SESSION_COOKIE } from '@/lib/constants';
import { getMessages } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { isSameOrigin } from '@/lib/security';

export async function POST(request: Request) {
  const messages = getMessages(await getLocale());

  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { message: messages.errors.forbidden },
      { status: 403 },
    );
  }

  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;

  if (token) {
    try {
      // Increment the server-side token version so the JWT is revoked
      // immediately, even if the cookie were replayed.
      await apiFetch('/api/auth/logout', { method: 'POST' }, token);
    } catch {
      // The cookie is still cleared if the API is unreachable. The token
      // remains valid until expiry, so the next login replaces it.
    }
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return response;
}
