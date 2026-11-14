import { getMessages } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { proxyJson } from '@/lib/proxy';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const messages = getMessages(await getLocale());
  const { id } = await context.params;

  return proxyJson(
    request,
    `/api/shifts/assignments/${encodeURIComponent(id)}/end`,
    { method: 'POST' },
    messages.shifts.endError,
  );
}
