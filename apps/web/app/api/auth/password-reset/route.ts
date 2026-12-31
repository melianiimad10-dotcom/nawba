import { confirmPasswordResetSchema } from '@nawba/shared';
import { NextResponse } from 'next/server';
import { apiFetch, ApiError } from '@/lib/api';
import { clientAddress } from '@/lib/client-address';
import { getWriteMessages, validationError } from '@/lib/proxy';

/** Public: the single-use token is the credential. */
export async function POST(request: Request) {
  const messages = await getWriteMessages(request);
  if (messages instanceof NextResponse) return messages;
  const parsed = confirmPasswordResetSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) return validationError(messages);
  try {
    await apiFetch('/api/auth/password-reset/confirm', {
      method: 'POST',
      headers: clientAddress(request),
      body: JSON.stringify(parsed.data),
    });
    return NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 502;
    return NextResponse.json({ message: messages.errors.validation }, { status });
  }
}
