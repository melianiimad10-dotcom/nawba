import { getMessages } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { proxyJson } from '@/lib/proxy';

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return proxyJson(
    request,
    `/api/holidays/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    getMessages(await getLocale()).errors.generic,
  );
}
