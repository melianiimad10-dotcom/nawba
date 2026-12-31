import type { ZodSchema } from 'zod';
import { getMessages } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { proxyJson, validationError } from '@/lib/proxy';

/** Validates the body, then replaces one record of the API. */
export function putJson(path: string, schema: ZodSchema) {
  return async (request: Request) => {
    const messages = getMessages(await getLocale());
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return validationError(messages);
    return proxyJson(
      request,
      path,
      { method: 'PUT', body: JSON.stringify(parsed.data) },
      messages.errors.generic,
    );
  };
}
