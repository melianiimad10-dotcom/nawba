import { getProxyContext, submitWithSession } from '@/lib/proxy';
import { NextResponse } from 'next/server';
import { createUserSchema } from '@nawba/shared';

export async function POST(request: Request) {
  const session = await getProxyContext(request, true);
  if (session instanceof NextResponse) return session;
  const { messages } = session;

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

  return submitWithSession(
    session,
    '/api/users',
    { method: 'POST', body: JSON.stringify(parsed.data) },
    {
      failure: messages.users.errorCreate,
      network: messages.users.connection,
      status: 201,
      conflict: messages.users.emailTaken,
    },
  );
}
