import { getWriteMessages, validationError } from '@/lib/proxy';
import { NextResponse } from 'next/server';
import { loginSchema } from '@nawba/shared';
import { apiFetch, ApiError } from '@/lib/api';
import { SESSION_COOKIE } from '@/lib/constants';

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
