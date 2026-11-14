import type {
  BranchListItem,
  EmployeeListResponse,
  ShiftAssignmentDto,
  ShiftDto,
} from '@workforce/shared';
import { redirect } from 'next/navigation';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { Table, TableWrap } from '@/components/ui/table';
import { apiFetch } from '@/lib/api';
import { interpolate } from '@/lib/i18n/interpolate';
import { getI18n } from '@/lib/i18n/server';
import { canManageShifts } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { ShiftAssignmentActions } from './shift-assignment-actions';
import { ShiftAssignmentForm } from './shift-assignment-form';
import { ShiftForm } from './shift-form';

function minuteLabel(minute: number): string {
  const hours = String(Math.floor(minute / 60)).padStart(2, '0');
  const minutes = String(minute % 60).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export default async function ShiftsPage() {
  const user = await requireUser();

  if (!canManageShifts(user)) {
    redirect('/dashboard');
  }

  const token = await getSessionToken();
  const { messages } = await getI18n();
  const t = messages.shifts;

  let loadError: string | null = null;
  const shifts = await apiFetch<ShiftDto[]>(
    '/api/shifts',
    {},
    token,
  ).catch(() => {
    loadError = t.loadError;
    return [];
  });

  const [branches, employees, assignments] = await Promise.all([
    apiFetch<BranchListItem[]>('/api/branches', {}, token).catch(
      () => [],
    ),
    apiFetch<EmployeeListResponse>(
      '/api/employees?page=1&pageSize=100',
      {},
      token,
    ).catch(
      () =>
        ({
          items: [],
          total: 0,
          page: 1,
          pageSize: 100,
        }) as EmployeeListResponse,
    ),
    apiFetch<ShiftAssignmentDto[]>(
      '/api/shifts/assignments',
      {},
      token,
    ).catch(() => []),
  ]);

  return (
    <div className="stack shift-page">
      <PageHeader
        className="page-head"
        eyebrow={t.eyebrow}
        title={t.title}
        description={t.subtitle}
        meta={
          <Badge tone="brand" dot>
            {shifts.length}
          </Badge>
        }
      />

      {loadError ? (
        <div className="alert alert-danger" role="alert">
          {loadError}
        </div>
      ) : null}

      <Panel className="shift-create-panel">
        <PanelHeader
          title={t.createTitle}
          description={t.createHint}
        />
        <ShiftForm branches={branches} />
      </Panel>

      <Panel className="shift-list-panel">
        <PanelHeader
          title={t.listTitle}
          description={t.listHint}
          actions={<Badge tone="neutral">{shifts.length}</Badge>}
        />
        {shifts.length === 0 ? (
          <EmptyState
            title={t.noShifts}
            hint={t.noShiftsHint}
          />
        ) : (
          <TableWrap>
            <Table>
              <caption className="sr-only">
                {t.listTitle}
              </caption>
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
                        .map(
                          (day) =>
                            t.dayLabels[day - 1] ?? String(day),
                        )
                        .join(', ')}
                    </td>
                    <td>{shift.breakMinutes}</td>
                    <td>{shift.graceMinutes}</td>
                    <td>
                      {shift.effectiveFrom}
                      {' → '}
                      {shift.effectiveTo ??
                        messages.common.notAvailable}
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

      <Panel className="shift-assignment-panel">
        <PanelHeader
          title={t.assignTitle}
          description={t.assignHint}
        />
        <ShiftAssignmentForm
          employees={employees.items}
          shifts={shifts}
        />
      </Panel>

      <Panel className="assignment-list-panel">
        <PanelHeader
          title={t.assignmentList}
          description={t.assignmentListHint}
          actions={
            <Badge tone="neutral">{assignments.length}</Badge>
          }
        />
        {assignments.length === 0 ? (
          <EmptyState title={t.noAssignments} />
        ) : (
          <TableWrap>
            <Table>
              <caption className="sr-only">
                {t.assignmentList}
              </caption>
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
                        <Avatar
                          name={assignment.employeeName}
                          size="sm"
                        />
                        <div>
                          <p className="person-name">
                            {assignment.employeeName}
                          </p>
                          <p className="person-meta">
                            <bdi>
                              {assignment.employeeNumber}
                            </bdi>
                          </p>
                        </div>
                      </div>
                    </td>
                    <td>{assignment.shiftName}</td>
                    <td>{assignment.branchName}</td>
                    <td>{assignment.effectiveFrom}</td>
                    <td>
                      {assignment.effectiveTo ??
                        messages.common.notAvailable}
                    </td>
                    <td>
                      <Badge
                        tone={
                          assignment.effectiveTo
                            ? 'neutral'
                            : 'success'
                        }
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
                        <ShiftAssignmentActions
                          assignment={assignment}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </TableWrap>
        )}
      </Panel>
    </div>
  );
}
