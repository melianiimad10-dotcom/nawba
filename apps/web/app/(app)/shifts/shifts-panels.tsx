import type { ShiftAssignmentDto, ShiftDto } from '@nawba/shared';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { Table, TableWrap } from '@/components/ui/table';
import { interpolate } from '@/lib/i18n/interpolate';
import type { Messages } from '@/lib/i18n/messages';
import { ShiftAssignmentActions } from './shift-assignment-actions';

function minuteLabel(minute: number): string {
  const hours = String(Math.floor(minute / 60)).padStart(2, '0');
  const minutes = String(minute % 60).padStart(2, '0');
  return `${hours}:${minutes}`;
}

/** Renders the table of configured shift templates and assignment counts. */
export function ShiftListPanel({
  shifts,
  messages,
}: {
  shifts: ShiftDto[];
  messages: Messages;
}) {
  const t = messages.shifts;
  return (
    <Panel className="shift-list-panel">
      <PanelHeader
        title={t.listTitle}
        description={t.listHint}
        actions={<Badge tone="neutral">{shifts.length}</Badge>}
      />
      {shifts.length === 0 ? (
        <EmptyState title={t.noShifts} hint={t.noShiftsHint} />
      ) : (
        <TableWrap>
          <Table>
            <caption className="sr-only">{t.listTitle}</caption>
            <thead>
              <tr>
                <th scope="col">{t.name}</th>
                <th scope="col">{t.branch}</th>
                <th scope="col">{t.timeRange}</th>
                <th scope="col">{t.workingDays}</th>
                <th scope="col">{t.breakMinutes}</th>
                <th scope="col">{t.graceMinutes}</th>
                <th scope="col">{t.effectiveFrom}</th>
                <th scope="col">{t.assignments}</th>
              </tr>
            </thead>
            <tbody>
              {shifts.map((shift) => (
                <tr key={shift.id}>
                  <td>{shift.name}</td>
                  <td>{shift.branchName}</td>
                  <td>
                    {interpolate(t.timeRange, {
                      start: minuteLabel(shift.startMinute),
                      end: minuteLabel(shift.endMinute),
                    })}
                  </td>
                  <td>
                    {shift.workingDays
                      .map((day) => t.dayLabels[day - 1] ?? String(day))
                      .join(', ')}
                  </td>
                  <td>{shift.breakMinutes}</td>
                  <td>{shift.graceMinutes}</td>
                  <td>
                    {shift.effectiveFrom}
                    {' → '}
                    {shift.effectiveTo ?? messages.common.notAvailable}
                  </td>
                  <td>
                    <Badge tone="neutral">
                      {interpolate(t.assignments, {
                        count: String(shift.assignmentCount),
                      })}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      )}
    </Panel>
  );
}

/** Renders active and ended employee shift assignments with end actions. */
export function AssignmentListPanel({
  assignments,
  messages,
}: {
  assignments: ShiftAssignmentDto[];
  messages: Messages;
}) {
  const t = messages.shifts;
  return (
    <Panel className="assignment-list-panel">
      <PanelHeader
        title={t.assignmentList}
        description={t.assignmentListHint}
        actions={<Badge tone="neutral">{assignments.length}</Badge>}
      />
      {assignments.length === 0 ? (
        <EmptyState title={t.noAssignments} />
      ) : (
        <TableWrap>
          <Table>
            <caption className="sr-only">{t.assignmentList}</caption>
            <thead>
              <tr>
                <th scope="col">{t.employee}</th>
                <th scope="col">{t.shift}</th>
                <th scope="col">{t.branch}</th>
                <th scope="col">{t.effectiveFrom}</th>
                <th scope="col">{t.effectiveTo}</th>
                <th scope="col">{messages.common.status}</th>
                <th scope="col">{messages.common.actions}</th>
              </tr>
            </thead>
            <tbody>
              {assignments.map((assignment) => (
                <tr key={assignment.id}>
                  <td>
                    <div className="person">
                      <Avatar name={assignment.employeeName} size="sm" />
                      <div>
                        <p className="person-name">{assignment.employeeName}</p>
                        <p className="person-meta">
                          <bdi>{assignment.employeeNumber}</bdi>
                        </p>
                      </div>
                    </div>
                  </td>
                  <td>{assignment.shiftName}</td>
                  <td>{assignment.branchName}</td>
                  <td>{assignment.effectiveFrom}</td>
                  <td>
                    {assignment.effectiveTo ?? messages.common.notAvailable}
                  </td>
                  <td>
                    <Badge
                      tone={assignment.effectiveTo ? 'neutral' : 'success'}
                      dot
                    >
                      {assignment.effectiveTo
                        ? t.endedAssignment
                        : t.activeAssignment}
                    </Badge>
                  </td>
                  <td>
                    {assignment.effectiveTo ? (
                      <span className="muted">
                        {messages.common.notAvailable}
                      </span>
                    ) : (
                      <ShiftAssignmentActions assignment={assignment} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      )}
    </Panel>
  );
}
