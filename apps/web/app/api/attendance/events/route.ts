import { getProxyContext, submitWithSession, validationError } from '@/lib/proxy';
import { NextResponse } from 'next/server';
import { createAttendanceEventSchema } from '@nawba/shared';

export async function POST(request: Request) {
  const session = await getProxyContext(request, true);
  if (session instanceof NextResponse) return session;
  const { messages } = session;

  const body = await request.json().catch(() => null);
  const parsed = createAttendanceEventSchema.safeParse(body);
  if (!parsed.success) {
    return validationError(messages);
  }

  return submitWithSession(
    session,
    '/api/attendance/events',
    { method: 'POST', body: JSON.stringify(parsed.data) },
    {
      failure: messages.attendance.error,
      network: messages.attendance.connection,
    },
  );
}
