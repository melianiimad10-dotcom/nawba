import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import {
  createEmployeeSchema,
  type AuthenticatedUser,
} from '@workforce/shared';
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

  let user: AuthenticatedUser;
  try {
    user = await apiFetch<AuthenticatedUser>(
      '/api/auth/me',
      {},
      token,
    );
  } catch {
    return NextResponse.json(
      { message: messages.errors.unauthorized },
      { status: 401 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = createEmployeeSchema.safeParse({
    ...(typeof body === 'object' && body !== null ? body : {}),
    organizationId: user.organizationId,
  });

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
      '/api/employees',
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
        error.status === 401
          ? messages.errors.unauthorized
          : error.status === 403
            ? messages.errors.forbidden
            : error.status === 400
              ? messages.errors.validation
              : messages.employees.errorCreate;
      return NextResponse.json(
        { message },
        { status: error.status },
      );
    }
    return NextResponse.json(
      { message: messages.employees.connection },
      { status: 502 },
    );
  }
}
