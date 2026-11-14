import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createAttendanceEventSchema } from '@workforce/shared';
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

  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;

  if (!token) {
    return NextResponse.json(
      { message: messages.errors.unauthorized },
      { status: 401 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = createAttendanceEventSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { message: messages.errors.validation },
      { status: 400 },
    );
  }

  try {
    const result = await apiFetch<Record<string, unknown>>(
      '/api/attendance/events',
      {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      },
      token,
    );
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof ApiError) {
      const message =
        error.status === 401
          ? messages.errors.unauthorized
          : error.status === 403
            ? messages.errors.forbidden
            : error.status === 400
              ? messages.errors.validation
              : messages.attendance.error;
      return NextResponse.json(
        { message },
        { status: error.status },
      );
    }
    return NextResponse.json(
      { message: messages.attendance.connection },
      { status: 502 },
    );
  }
}
