import type {
  AttendanceEventType,
  CorrectionRequestDto,
  LeaveRequestDto,
  OvertimeRequestDto,
  PagedResult,
} from '@workforce/shared';
import { redirect } from 'next/navigation';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Table, TableWrap } from '@/components/ui/table';
import { apiFetch } from '@/lib/api';
import {
  formatDateTime,
  formatMinutes,
} from '@/lib/format';
import { getI18n } from '@/lib/i18n/server';
import { canApproveRequests } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { DecisionButtons } from './decision-buttons';
import {
  RequestsTabs,
  type RequestsTab,
} from './requests-tabs';

function emptyPage<T>(): PagedResult<T> {
  return { items: [], total: 0, page: 1, pageSize: 50 };
}

export default async function RequestsPage() {
  const user = await requireUser();

  if (!canApproveRequests(user)) {
    redirect('/dashboard');
  }

  const token = await getSessionToken();
  const { messages, locale } = await getI18n();
  const t = messages.requests;

  async function load<T>(path: string, fallback: T): Promise<T> {
    try {
      return await apiFetch<T>(path, {}, token);
    } catch {
      return fallback;
    }
  }

  const [corrections, leave, overtime] = await Promise.all([
    load<PagedResult<CorrectionRequestDto>>(
      '/api/attendance/corrections?status=pending&pageSize=50',
      emptyPage<CorrectionRequestDto>(),
    ),
    load<PagedResult<LeaveRequestDto>>(
      '/api/leave/requests?status=pending&pageSize=50',
      emptyPage<LeaveRequestDto>(),
    ),
    load<PagedResult<OvertimeRequestDto>>(
      '/api/overtime/requests?status=pending&pageSize=50',
      emptyPage<OvertimeRequestDto>(),
    ),
  ]);

  const correctionTypeLabels: Record<
    AttendanceEventType,
    string
  > = {
    check_in: messages.attendance.checkIn,
    check_out: messages.attendance.checkOut,
    break_start: messages.attendance.breakStart,
    break_end: messages.attendance.breakEnd,
    temporary_exit: messages.me.temporaryExit,
    return: messages.me.return,
  };

  const total =
    corrections.total + leave.total + overtime.total;

  const correctionContent = (
    <TableWrap>
      <Table>
        <caption className="sr-only">{t.corrections}</caption>
        <thead>
          <tr>
            <th scope="col">{t.employee}</th>
            <th scope="col">{t.type}</th>
            <th scope="col">{t.date}</th>
            <th scope="col">{t.reason}</th>
            <th scope="col">{messages.common.actions}</th>
          </tr>
        </thead>
        <tbody>
          {corrections.items.map((item) => (
            <tr key={item.id}>
              <td>
                <div className="person">
                  <Avatar name={item.employeeName} size="sm" />
                  <div>
                    <p className="person-name">
                      {item.employeeName}
                    </p>
                    <p className="person-meta">
                      <bdi>{item.employeeNumber}</bdi>
                    </p>
                  </div>
                </div>
              </td>
              <td>
                {correctionTypeLabels[item.type] ?? item.type}
              </td>
              <td>
                {formatDateTime(
                  item.occurredAt,
                  user.timezone,
                  locale,
                )}
              </td>
              <td>{item.reason}</td>
              <td>
                <DecisionButtons
                  kind="correction"
                  id={item.id}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </TableWrap>
  );

  const leaveContent = (
    <TableWrap>
      <Table>
        <caption className="sr-only">{t.leave}</caption>
        <thead>
          <tr>
            <th scope="col">{t.employee}</th>
            <th scope="col">{t.type}</th>
            <th scope="col">{t.from}</th>
            <th scope="col">{t.to}</th>
            <th scope="col">{t.days}</th>
            <th scope="col">{t.reason}</th>
            <th scope="col">{messages.common.actions}</th>
          </tr>
        </thead>
        <tbody>
          {leave.items.map((item) => (
            <tr key={item.id}>
              <td>
                <div className="person">
                  <Avatar name={item.employeeName} size="sm" />
                  <div>
                    <p className="person-name">
                      {item.employeeName}
                    </p>
                    <p className="person-meta">
                      <bdi>{item.employeeNumber}</bdi>
                    </p>
                  </div>
                </div>
              </td>
              <td>{item.leaveTypeName}</td>
              <td>{item.startDate}</td>
              <td>{item.endDate}</td>
              <td>{item.days}</td>
              <td>{item.reason}</td>
              <td>
                <DecisionButtons kind="leave" id={item.id} />
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </TableWrap>
  );

  const overtimeContent = (
    <TableWrap>
      <Table>
        <caption className="sr-only">{t.overtime}</caption>
        <thead>
          <tr>
            <th scope="col">{t.employee}</th>
            <th scope="col">{t.date}</th>
            <th scope="col">{t.minutes}</th>
            <th scope="col">{t.reason}</th>
            <th scope="col">{messages.common.actions}</th>
          </tr>
        </thead>
        <tbody>
          {overtime.items.map((item) => (
            <tr key={item.id}>
              <td>
                <div className="person">
                  <Avatar name={item.employeeName} size="sm" />
                  <div>
                    <p className="person-name">
                      {item.employeeName}
                    </p>
                    <p className="person-meta">
                      <bdi>{item.employeeNumber}</bdi>
                    </p>
                  </div>
                </div>
              </td>
              <td>{item.date}</td>
              <td>
                {formatMinutes(
                  item.minutes,
                  messages.common,
                )}
              </td>
              <td>{item.reason}</td>
              <td>
                <DecisionButtons
                  kind="overtime"
                  id={item.id}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </TableWrap>
  );

  const tabs: RequestsTab[] = [
    {
      id: 'corrections',
      label: t.corrections,
      count: corrections.total,
      content: correctionContent,
    },
    {
      id: 'leave',
      label: t.leave,
      count: leave.total,
      content: leaveContent,
    },
    {
      id: 'overtime',
      label: t.overtime,
      count: overtime.total,
      content: overtimeContent,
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
        <RequestsTabs
          tabs={tabs}
          ariaLabel={t.title}
          emptyLabel={t.empty}
        />
      )}
    </div>
  );
}
