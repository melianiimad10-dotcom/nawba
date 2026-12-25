import { organizationKindSchema } from '@nawba/shared';
import { getMessages } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { proxyJson, validationError } from '@/lib/proxy';

/** Says what the establishment is. The API decides who may change it. */
export async function PUT(request: Request) {
  const messages = getMessages(await getLocale());
  const parsed = organizationKindSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return validationError(messages);
  return proxyJson(
    request,
    '/api/organizations/kind',
    { method: 'PUT', body: JSON.stringify(parsed.data) },
    messages.errors.generic,
  );
}
