import { NextResponse } from 'next/server';
import { qrScanSchema } from '@workforce/shared';
import { getMessages } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { proxyJson } from '@/lib/proxy';

export async function POST(request: Request) {
  const messages = getMessages(await getLocale());
  const body = await request.json().catch(() => null);
  const parsed = qrScanSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { message: messages.errors.validation },
      { status: 400 },
    );
  }

  return proxyJson(
    request,
    '/api/attendance/qr/scan',
    {
      method: 'POST',
      body: JSON.stringify(parsed.data),
    },
    messages.qr.scanError,
    201,
  );
}
