import { getMessages } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { proxyJson } from '@/lib/proxy';

export async function GET(request: Request) {
  const messages = getMessages(await getLocale());

  return proxyJson(
    request,
    '/api/qr-codes',
    { method: 'GET' },
    messages.qr.loadError,
  );
}
