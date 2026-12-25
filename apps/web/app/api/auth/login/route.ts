import { getWriteMessages, validationError } from '@/lib/proxy';
import { NextResponse } from 'next/server';
import { loginSchema, MFA_INVALID, MFA_REQUIRED } from '@nawba/shared';
import { apiFetch, ApiError } from '@/lib/api';
import { clientAddress } from '@/lib/client-address';
import { SESSION_COOKIE } from '@/lib/constants';

/** Start the API while the user fills in the form. Never send credentials. */
export async function HEAD() {
  try {
    await apiFetch('/api/health', { signal: AbortSignal.timeout(8000) });
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}

/**
 * Create an HTTP-only session from the API response. Only the public
 * user data belongs in the JSON body. Check origin before issuing the
 * cookie to avoid signing a visitor into a different account.
 */
export async function POST(request: Request) {
  const messages = await getWriteMessages(request);
  if (messages instanceof NextResponse) return messages;

  const body = await request.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);

  if (!parsed.success) {
    return validationError(messages);
  }

  try {
    const result = await apiFetch<{
      accessToken: string;
      user: {
        id: string;
        email: string;
        fullName: string;
      };
    }>('/api/auth/login', {
      method: 'POST',
      // Names the device in the person's own list of sessions.
      headers: {
        'User-Agent': request.headers.get('user-agent') ?? '',
        ...clientAddress(request),
      },
      signal: AbortSignal.timeout(12000),
      body: JSON.stringify(parsed.data),
    });

    const response = NextResponse.json(
      { user: result.user },
      { headers: { 'Cache-Control': 'no-store' } },
    );
    response.cookies.set(SESSION_COOKIE, result.accessToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60,
    });
    return response;
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') {
      return NextResponse.json({ message: messages.login.connection }, { status: 504 });
    }
    if (
      error instanceof ApiError &&
      (error.message === MFA_REQUIRED || error.message === MFA_INVALID)
    ) {
      return NextResponse.json(
        { code: error.message, message: messages.login.codeInvalid },
        { status: 401, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (error instanceof ApiError) {
      return NextResponse.json(
        {
          message:
            error.status === 401
              ? messages.login.invalid
              : messages.login.genericError,
        },
        { status: error.status },
      );
    }
    return NextResponse.json(
      { message: messages.login.connection },
      { status: 502 },
    );
  }
}
