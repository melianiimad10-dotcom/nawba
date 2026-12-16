import type { ReactNode } from 'react';
import type {
  AttendanceEventType,
  CorrectionRequestDto,
  LeaveRequestDto,
  OvertimeRequestDto,
} from '@nawba/shared';
import { Avatar } from '@/components/ui/avatar';
import { Table, TableWrap } from '@/components/ui/table';
import { formatDateTime, formatMinutes } from '@/lib/format';
import type { Messages } from '@/lib/i18n/messages';
import type { Locale } from '@/lib/i18n/types';
import { DecisionButtons } from './decision-buttons';

function EmployeeCell({ name, number }: { name: string; number: string }) {
  return (
    <div className="person">
      <Avatar name={name} size="sm" />
      <div>
        <p className="person-name">{name}</p>
        <p className="person-meta">
          <bdi>{number}</bdi>
        </p>
      </div>
    </div>
  );
}

/** Keep employee, reason and decision columns aligned across request types. */
function RequestTable<T extends CorrectionRequestDto | LeaveRequestDto | OvertimeRequestDto>({
  items,
  messages,
  kind,
  caption,
  headings,
  cells,
}: {
  items: T[];
  messages: Messages;
  kind: 'correction' | 'overtime' | 'leave';
  caption: string;
  headings: string[];
  cells: (item: T) => ReactNode;
}) {
  const t = messages.requests;
  return (
    <TableWrap>
      <Table>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{t.employee}</th>
            {headings.map((heading) => (
              <th key={heading} scope="col">
                {heading}
              </th>
            ))}
            <th scope="col">{t.reason}</th>
            <th scope="col">{messages.common.actions}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>
                <EmployeeCell name={item.employeeName} number={item.employeeNumber} />
              </td>
              {cells(item)}
              <td>{item.reason}</td>
              <td>
                <DecisionButtons kind={kind} id={item.id} />
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </TableWrap>
  );
}

/** Pending attendance correction requests table with approve/reject actions. */
export function CorrectionsRequestsTable({
  items,
  timezone,
  locale,
  messages,
}: {
  items: CorrectionRequestDto[];
  timezone: string;
  locale: Locale;
  messages: Messages;
}) {
  const t = messages.requests;
  const labels: Record<AttendanceEventType, string> = {
    check_in: messages.attendance.checkIn,
    check_out: messages.attendance.checkOut,
    break_start: messages.attendance.breakStart,
    break_end: messages.attendance.breakEnd,
    temporary_exit: messages.me.temporaryExit,
    return: messages.me.return,
  };
  return (
    <RequestTable
      items={items}
      messages={messages}
      kind="correction"
      caption={t.corrections}
      headings={[t.type, t.date]}
      cells={(item) => (
        <>
          <td>{labels[item.type] ?? item.type}</td>
          <td>{formatDateTime(item.occurredAt, timezone, locale)}</td>
        </>
      )}
    />
  );
}

/** Pending leave requests table with approve/reject actions. */
export function LeaveRequestsTable({
  items,
  messages,
}: {
  items: LeaveRequestDto[];
  messages: Messages;
}) {
  const t = messages.requests;
  return (
    <RequestTable
      items={items}
      messages={messages}
      kind="leave"
      caption={t.leave}
      headings={[t.type, t.from, t.to, t.days]}
      cells={(item) => (
        <>
          <td>{item.leaveTypeName}</td>
          <td>{item.startDate}</td>
          <td>{item.endDate}</td>
          <td>{item.days}</td>
        </>
      )}
    />
  );
}

/** Pending overtime requests table with approve/reject actions. */
export function OvertimeRequestsTable({
  items,
  messages,
}: {
  items: OvertimeRequestDto[];
  messages: Messages;
}) {
  const t = messages.requests;
  return (
    <RequestTable
      items={items}
      messages={messages}
      kind="overtime"
      caption={t.overtime}
      headings={[t.date, t.minutes]}
      cells={(item) => (
        <>
          <td>{item.date}</td>
          <td>{formatMinutes(item.minutes, messages.common)}</td>
        </>
      )}
    />
  );
}
