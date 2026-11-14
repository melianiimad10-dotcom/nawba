import { NextResponse } from 'next/server';
import { decideRequestSchema } from '@workforce/shared';
import { getMessages } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { proxyJson } from '@/lib/proxy';

const PATHS: Record<string, string> = {
  correction: '/api/attendance/corrections',
  leave: '/api/leave/requests',
  overtime: '/api/overtime/requests',
};

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const messages = getMessages(await getLocale());
  const body = (await request.json().catch(() => null)) as
    | {
        kind?: unknown;
        action?: unknown;
        note?: unknown;
      }
    | null;
  const kind =
    typeof body?.kind === 'string' ? body.kind : undefined;
  const action =
    typeof body?.action === 'string' ? body.action : undefined;
  const note =
    typeof body?.note === 'string' ? body.note : undefined;

  if (
    !kind ||
    !PATHS[kind] ||
    (action !== 'approve' && action !== 'reject')
  ) {
    return NextResponse.json(
      { message: messages.errors.validation },
      { status: 400 },
    );
  }

  const parsed = decideRequestSchema.safeParse({
    decision: action === 'approve' ? 'approved' : 'rejected',
    note,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { message: messages.errors.validation },
      { status: 400 },
    );
  }

  const { id } = await context.params;

  return proxyJson(
    request,
    `${PATHS[kind]}/${id}/decision`,
    {
      method: 'POST',
      body: JSON.stringify(parsed.data),
    },
    messages.requests.error,
  );
}
