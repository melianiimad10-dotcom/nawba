import { NextResponse } from 'next/server';
import { attendanceReportQuerySchema } from '@workforce/shared';
import { getMessages } from '@/lib/i18n/messages';
import { getLocale } from '@/lib/i18n/server';
import { proxyFile, proxyJson } from '@/lib/proxy';

export async function GET(request: Request) {
  const messages = getMessages(await getLocale());
  const url = new URL(request.url);
  const parsed = attendanceReportQuerySchema.safeParse(
    Object.fromEntries(url.searchParams.entries()),
  );

  if (!parsed.success) {
    return NextResponse.json(
      { message: messages.errors.validation },
      { status: 400 },
    );
  }

  const search = new URLSearchParams();
  for (const [key, value] of url.searchParams.entries()) {
    search.set(key, value);
  }

  const path = `/api/reports/attendance?${search.toString()}`;

  if (parsed.data.format === 'json') {
    return proxyJson(
      request,
      path,
      { method: 'GET' },
      messages.reports.error,
    );
  }

  return proxyFile(request, path, messages.reports.error);
}
