import { NextResponse } from 'next/server';
import { createOvertimeRequestSchema } from '@workforce/shared';
import { getMessages } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { proxyJson } from '@/lib/proxy';

export async function POST(request: Request) {
  const messages = getMessages(await getLocale());
  const body = await request.json().catch(() => null);
  const parsed = createOvertimeRequestSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { message: messages.errors.validation },
      { status: 400 },
    );
  }

  return proxyJson(
    request,
    '/api/overtime/requests',
    {
      method: 'POST',
      body: JSON.stringify(parsed.data),
    },
    messages.me.overtimeError,
    201,
  );
}
