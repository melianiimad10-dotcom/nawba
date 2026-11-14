import { getMessages } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { proxyJson } from '@/lib/proxy';

export async function GET(request: Request) {
  const messages = getMessages(await getLocale());
  const query = new URL(request.url).search;

  return proxyJson(
    request,
    `/api/qr-scans${query}`,
    { method: 'GET' },
    messages.qr.loadError,
  );
}
