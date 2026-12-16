import { getProxyContext, submitWithSession, validationError } from '@/lib/proxy';
import { NextResponse } from 'next/server';
import { updateUserRolesSchema } from '@nawba/shared';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getProxyContext(request, true);
  if (session instanceof NextResponse) return session;
  const { messages } = session;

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
      return validationError(messages);
    }

    path = `/api/users/${id}/roles`;
    init = {
      method: 'PUT',
      body: JSON.stringify(parsed.data),
    };
  }

  if (!path) {
    return validationError(messages);
  }

  return submitWithSession(session, path, init, {
    failure: messages.users.errorAction,
    network: messages.users.connection,
  });
}
