import { NextResponse } from 'next/server';
import { createDepartmentSchema } from '@workforce/shared';
import { getMessages } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { proxyJson } from '@/lib/proxy';

export async function GET(request: Request) {
  const messages = getMessages(await getLocale());
  const query = new URL(request.url).search;

  return proxyJson(
    request,
    `/api/departments${query}`,
    { method: 'GET' },
    messages.branches.departmentLoadError,
  );
}

export async function POST(request: Request) {
  const messages = getMessages(await getLocale());
  const body = await request.json().catch(() => null);
  const parsed = createDepartmentSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { message: messages.errors.validation },
      { status: 400 },
    );
  }

  return proxyJson(
    request,
    '/api/departments',
    {
      method: 'POST',
      body: JSON.stringify(parsed.data),
    },
    messages.branches.departmentCreateError,
    201,
  );
}
