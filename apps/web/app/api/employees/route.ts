import { getProxyContext, submitWithSession } from '@/lib/proxy';
import { apiFetch } from '@/lib/api';
import { NextResponse } from 'next/server';
import { createEmployeeSchema, type AuthenticatedUser } from '@nawba/shared';

/** Verify the account before deriving the organization for employee creation. */
export async function POST(request: Request) {
  const session = await getProxyContext(request, true);
  if (session instanceof NextResponse) return session;
  const { messages } = session;

  // Derive tenancy from the authenticated account, overriding any client value.
  const user = await apiFetch<AuthenticatedUser>(
    '/api/auth/me',
    {},
    session.token,
  ).catch(() => null);
  if (!user) {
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

  return submitWithSession(
    session,
    '/api/employees',
    { method: 'POST', body: JSON.stringify(parsed.data) },
    {
      failure: messages.employees.errorCreate,
      network: messages.employees.connection,
      status: 201,
    },
  );
}
