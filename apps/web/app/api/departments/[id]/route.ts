import { NextResponse } from 'next/server';
import { updateDepartmentSchema } from '@workforce/shared';
import { getMessages } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { proxyJson } from '@/lib/proxy';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const messages = getMessages(await getLocale());
  const body = await request.json().catch(() => null);
  const parsed = updateDepartmentSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { message: messages.errors.validation },
      { status: 400 },
    );
  }

  const { id } = await context.params;

  return proxyJson(
    request,
    `/api/departments/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(parsed.data),
    },
    messages.branches.departmentUpdateError,
  );
}
