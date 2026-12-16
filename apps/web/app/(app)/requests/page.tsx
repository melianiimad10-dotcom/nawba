import type {
  CorrectionRequestDto,
  LeaveRequestDto,
  OvertimeRequestDto,
  PagedResult,
} from '@nawba/shared';
import { redirect } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { apiFetch } from '@/lib/api';
import { getI18n } from '@/lib/i18n/server';
import { canApproveRequests } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import {
  CorrectionsRequestsTable,
  LeaveRequestsTable,
  OvertimeRequestsTable,
} from './requests-tables';
import { RequestsTabs, type RequestsTab } from './requests-tabs';

function emptyPage<T>(): PagedResult<T> {
  return { items: [], total: 0, page: 1, pageSize: 50 };
}

async function safeLoad<T>(
  path: string,
  token: string | undefined,
  fallback: T,
): Promise<T> {
  try {
    return await apiFetch<T>(path, {}, token);
  } catch {
    return fallback;
  }
}

/** Manager approval inbox grouping pending corrections, leave, and overtime requests. */
export default async function RequestsPage() {
  const user = await requireUser();
  if (!canApproveRequests(user)) {
    redirect('/dashboard');
  }

  const token = await getSessionToken();
  const { messages, locale } = await getI18n();
  const t = messages.requests;

  const [corrections, leave, overtime] = await Promise.all([
    safeLoad(
      '/api/attendance/corrections?status=pending&pageSize=50',
      token,
      emptyPage<CorrectionRequestDto>(),
    ),
    safeLoad(
      '/api/leave/requests?status=pending&pageSize=50',
      token,
      emptyPage<LeaveRequestDto>(),
    ),
    safeLoad(
      '/api/overtime/requests?status=pending&pageSize=50',
      token,
      emptyPage<OvertimeRequestDto>(),
    ),
  ]);

  const total = corrections.total + leave.total + overtime.total;
  const tabs: RequestsTab[] = [
    {
      id: 'corrections',
      label: t.corrections,
      count: corrections.total,
      content: (
        <CorrectionsRequestsTable
          items={corrections.items}
          timezone={user.timezone}
          locale={locale}
          messages={messages}
        />
      ),
    },
    {
      id: 'leave',
      label: t.leave,
      count: leave.total,
      content: <LeaveRequestsTable items={leave.items} messages={messages} />,
    },
    {
      id: 'overtime',
      label: t.overtime,
      count: overtime.total,
      content: (
        <OvertimeRequestsTable items={overtime.items} messages={messages} />
      ),
    },
  ];

  return (
    <div className="stack">
      <PageHeader
        eyebrow={t.eyebrow}
        title={t.title}
        description={t.subtitle}
        meta={
          <Badge tone="brand" dot>
            {total}
          </Badge>
        }
      />
      {total === 0 ? (
        <EmptyState title={t.empty} />
      ) : (
        <RequestsTabs tabs={tabs} ariaLabel={t.title} emptyLabel={t.empty} />
      )}
    </div>
  );
}
