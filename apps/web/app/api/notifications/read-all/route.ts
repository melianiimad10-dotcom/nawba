import { getMessages } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { proxyJson } from '@/lib/proxy';

export async function POST(request: Request) {
  const messages = getMessages(await getLocale());
  return proxyJson(
    request,
    '/api/notifications/read-all',
    { method: 'POST' },
    messages.errors.generic,
  );
}
