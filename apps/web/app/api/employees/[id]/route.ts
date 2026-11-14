import { NextResponse } from 'next/server';
import { updateEmployeeSchema } from '@workforce/shared';
import { getMessages } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { proxyJson } from '@/lib/proxy';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const messages = getMessages(await getLocale());
  const body = await request.json().catch(() => null);
  const parsed = updateEmployeeSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { message: messages.errors.validation },
      { status: 400 },
    );
  }

  const { id } = await context.params;

  return proxyJson(
    request,
    `/api/employees/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(parsed.data),
    },
    messages.employees.updateError,
  );
}
