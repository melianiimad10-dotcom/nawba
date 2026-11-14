import { NextResponse } from 'next/server';
import { updateMyProfileSchema } from '@workforce/shared';
import { getMessages } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { proxyJson } from '@/lib/proxy';

export async function PATCH(request: Request) {
  const messages = getMessages(await getLocale());
  const body = await request.json().catch(() => null);
  const parsed = updateMyProfileSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { message: messages.errors.validation },
      { status: 400 },
    );
  }

  return proxyJson(
    request,
    '/api/me/profile',
    {
      method: 'PATCH',
      body: JSON.stringify(parsed.data),
    },
    messages.me.profileError,
  );
}
