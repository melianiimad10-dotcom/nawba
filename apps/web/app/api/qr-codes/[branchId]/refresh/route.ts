import { getMessages } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { proxyJson } from '@/lib/proxy';

export async function POST(
  request: Request,
  context: { params: Promise<{ branchId: string }> },
) {
  const messages = getMessages(await getLocale());
  const { branchId } = await context.params;

  return proxyJson(
    request,
    `/api/qr-codes/${encodeURIComponent(branchId)}/refresh`,
    { method: 'POST' },
    messages.qr.actionError,
  );
}
