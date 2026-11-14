import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createUserSchema } from '@workforce/shared';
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

  const token = (await cookies()).get(SESSION_COOKIE)?.value;

  if (!token) {
    return NextResponse.json(
      { message: messages.errors.unauthorized },
      { status: 401 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = createUserSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        message: messages.errors.validation,
        issues: parsed.error.issues,
      },
      { status: 400 },
    );
  }

  try {
    const result = await apiFetch<Record<string, unknown>>(
      '/api/users',
      {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      },
      token,
    );
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof ApiError) {
      const message =
        error.status === 409
          ? messages.users.emailTaken
          : error.status === 401
            ? messages.errors.unauthorized
            : error.status === 403
              ? messages.errors.forbidden
              : error.status === 400
                ? messages.errors.validation
                : messages.users.errorCreate;
      return NextResponse.json(
        { message },
        { status: error.status },
      );
    }

    return NextResponse.json(
      { message: messages.users.connection },
      { status: 502 },
    );
  }
}
