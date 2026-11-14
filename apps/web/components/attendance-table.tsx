'use client';

import type { AttendanceRow } from '@workforce/shared';
import { Avatar } from '@/components/ui/avatar';
import { EmptyState } from '@/components/ui/empty-state';
import { Table, TableWrap } from '@/components/ui/table';
import { formatMinutes, formatTime } from '@/lib/format';
import { useI18n } from '@/lib/i18n/client';
import { StatusBadge } from './status-badge';

export function AttendanceTable({
  rows,
  timeZone,
}: {
  rows: AttendanceRow[];
  timeZone: string;
}) {
  const { messages, locale } = useI18n();
  const t = messages.table;

  if (rows.length === 0) {
    return (
      <EmptyState
        title={messages.dashboard.emptyTitle}
        hint={messages.dashboard.emptyHint}
      />
    );
  }

  return (
    <TableWrap>
      <Table className="table-live">
        <caption className="sr-only">{t.caption}</caption>
        <thead>
          <tr>
            <th scope="col">{t.employee}</th>
            <th scope="col">{t.branch}</th>
            <th scope="col">{t.checkIn}</th>
            <th scope="col">{t.checkOut}</th>
            <th scope="col">{t.worked}</th>
            <th scope="col">{t.late}</th>
            <th scope="col">{t.status}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.employeeId}>
              <td>
                <div className="person">
                  <Avatar name={row.employeeName} size="sm" />
                  <div>
                    <p className="person-name">
                      {row.employeeName}
                    </p>
                    <p className="person-meta">
                      <bdi>{row.employeeNumber}</bdi>
                    </p>
                  </div>
                </div>
              </td>
              <td>{row.branchName}</td>
              <td>{formatTime(row.checkInAt, timeZone, locale)}</td>
              <td>{formatTime(row.checkOutAt, timeZone, locale)}</td>
              <td>
                {formatMinutes(
                  row.workedMinutes,
                  messages.common,
                )}
              </td>
              <td>
                {row.lateMinutes > 0
                  ? formatMinutes(row.lateMinutes, messages.common)
                  : '—'}
              </td>
              <td>
                <StatusBadge status={row.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </TableWrap>
  );
}
