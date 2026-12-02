import { NextResponse } from 'next/server';
import { loginSchema } from '@workforce/shared';
import { apiFetch, ApiError } from '@/lib/api';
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

  const body = await request.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { message: messages.errors.validation },
      { status: 400 },
    );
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
