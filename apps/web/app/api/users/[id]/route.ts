import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { updateUserRolesSchema } from '@workforce/shared';
import { apiFetch, ApiError } from '@/lib/api';
import { SESSION_COOKIE } from '@/lib/constants';
import { getMessages } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { isSameOrigin } from '@/lib/security';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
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

  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const action =
    typeof body === 'object' && body !== null
      ? (body as { action?: unknown }).action
      : undefined;

  let path: string | null = null;
  let init: RequestInit = { method: 'POST' };

  if (action === 'activate') {
    path = `/api/users/${id}/activate`;
  } else if (action === 'deactivate') {
    path = `/api/users/${id}/deactivate`;
  } else if (action === 'password-reset') {
    path = `/api/users/${id}/password-reset`;
  } else if (action === 'roles') {
    const parsed = updateUserRolesSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { message: messages.errors.validation },
        { status: 400 },
      );
    }

    path = `/api/users/${id}/roles`;
    init = {
      method: 'PUT',
      body: JSON.stringify(parsed.data),
    };
  }

  if (!path) {
    return NextResponse.json(
      { message: messages.errors.validation },
      { status: 400 },
    );
  }

  try {
    const result = await apiFetch<Record<string, unknown>>(
      path,
      init,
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
              : messages.users.errorAction;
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
