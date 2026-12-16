import type { MyAttendanceDayDto } from '@nawba/shared';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { Table, TableWrap } from '@/components/ui/table';
import {
  formatDate,
  formatMinutes,
  formatTime,
  statusTones,
} from '@/lib/format';
import type { Locale, Messages } from '@/lib/i18n/types';

/** Renders the recent attendance history table for the self-service workspace. */
export function MeHistoryPanel({
  history,
  timezone,
  locale,
  messages,
}: {
  history: MyAttendanceDayDto[];
  timezone: string;
  locale: Locale;
  messages: Messages;
}) {
  const t = messages.me;
  return (
    <Panel>
      <PanelHeader
        title={t.historyTitle}
        description={t.historyHint}
        actions={<Badge tone="neutral">{history.length}</Badge>}
      />
      {history.length === 0 ? (
        <EmptyState title={t.noHistory} />
      ) : (
        <TableWrap>
          <Table>
            <caption className="sr-only">{t.historyTitle}</caption>
            <thead>
              <tr>
                <th scope="col">{t.date}</th>
                <th scope="col">{t.status}</th>
                <th scope="col">{t.checkIn}</th>
                <th scope="col">{t.checkOut}</th>
                <th scope="col">{t.worked}</th>
                <th scope="col">{t.late}</th>
              </tr>
            </thead>
            <tbody>
              {[...history].reverse().map((day) => (
                <tr key={day.date}>
                  <td>{formatDate(day.date, timezone, locale)}</td>
                  <td>
                    <Badge tone={statusTones[day.status]} dot>
                      {messages.status[day.status]}
                    </Badge>
                  </td>
                  <td>{formatTime(day.checkInAt, timezone, locale)}</td>
                  <td>{formatTime(day.checkOutAt, timezone, locale)}</td>
                  <td>{formatMinutes(day.workedMinutes, messages.common)}</td>
                  <td>{formatMinutes(day.lateMinutes, messages.common)}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      )}
    </Panel>
  );
}
