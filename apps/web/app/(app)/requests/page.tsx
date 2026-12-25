import type {
  CorrectionRequestDto,
  LeaveRequestDto,
  OvertimeRequestDto,
  PagedResult,
} from '@nawba/shared';
import { redirect } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadFailed } from '@/components/ui/load-failed';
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

/** Manager approval inbox grouping pending corrections, leave, and overtime requests. */
export default async function RequestsPage() {
  const user = await requireUser();
  if (!canApproveRequests(user)) {
    redirect('/dashboard');
  }

  const token = await getSessionToken();
  const { messages, locale } = await getI18n();
  const t = messages.requests;

  /** null: the list could not be read, which is not the same as empty. */
  const load = <T,>(path: string) =>
    apiFetch<PagedResult<T>>(`${path}?status=pending&pageSize=50`, {}, token).catch(() => null);
  const [corrections, leave, overtime] = await Promise.all([
    load<CorrectionRequestDto>('/api/attendance/corrections'),
    load<LeaveRequestDto>('/api/leave/requests'),
    load<OvertimeRequestDto>('/api/overtime/requests'),
  ]);

  const lists = [corrections, leave, overtime];
  const complete = lists.every((list) => list !== null);
  const total = lists.reduce((sum, list) => sum + (list?.total ?? 0), 0);
  const tabs: RequestsTab[] = [
    {
      id: 'corrections',
      label: t.corrections,
      count: corrections?.total ?? null,
      content: corrections ? (
        <CorrectionsRequestsTable
          items={corrections.items}
          timezone={user.timezone}
          locale={locale}
          messages={messages}
        />
      ) : (
        <LoadFailed />
      ),
    },
    {
      id: 'leave',
      label: t.leave,
      count: leave?.total ?? null,
      content: leave ? (
        <LeaveRequestsTable items={leave.items} messages={messages} />
      ) : (
        <LoadFailed />
      ),
    },
    {
      id: 'overtime',
      label: t.overtime,
      count: overtime?.total ?? null,
      content: overtime ? (
        <OvertimeRequestsTable items={overtime.items} messages={messages} />
      ) : (
        <LoadFailed />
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
            {complete ? total : '—'}
          </Badge>
        }
      />
      {complete && total === 0 ? (
        <EmptyState title={t.empty} />
      ) : (
        <RequestsTabs tabs={tabs} ariaLabel={t.title} emptyLabel={t.empty} />
      )}
    </div>
  );
}
