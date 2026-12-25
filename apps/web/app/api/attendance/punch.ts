import { randomBytes } from 'node:crypto';
import { PUNCH_DEVICE_HEADER, PUNCH_DEVICE_PATTERN } from '@nawba/shared';
import { cookies } from 'next/headers';
import type { Messages } from '@/lib/i18n/messages/ar';
import { getMessages } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { proxyJson, validationError } from '@/lib/proxy';

export const DEVICE_COOKIE = 'nawba_device';
const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;
const MARK_BYTES = 32;

type Schema = {
  safeParse(value: unknown): { success: false } | { success: true; data: unknown };
};

/**
 * Forwards a punch with this browser's random mark, created at the first punch.
 * The mark describes nothing about the phone. See docs/ALERTS.md.
 */
export async function proxyPunch(
  request: Request,
  path: string,
  schema: Schema,
  fallback: (messages: Messages) => string,
) {
  const messages = getMessages(await getLocale());
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return validationError(messages);

  const known = (await cookies()).get(DEVICE_COOKIE)?.value;
  const usable = known !== undefined && PUNCH_DEVICE_PATTERN.test(known);
  const mark = usable ? known : randomBytes(MARK_BYTES).toString('base64url');
  const response = await proxyJson(
    request,
    path,
    {
      method: 'POST',
      body: JSON.stringify(parsed.data),
      headers: { [PUNCH_DEVICE_HEADER]: mark },
    },
    fallback(messages),
    201,
  );
  if (response.ok && !usable) {
    response.cookies.set(DEVICE_COOKIE, mark, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: ONE_YEAR_SECONDS,
    });
  }
  return response;
}
