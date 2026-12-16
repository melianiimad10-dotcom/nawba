import type {
  BranchListItem,
  EmployeeListResponse,
  ShiftAssignmentDto,
  ShiftDto,
} from '@nawba/shared';
import { redirect } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/ui/page-header';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { apiFetch } from '@/lib/api';
import { getI18n } from '@/lib/i18n/server';
import { canManageShifts } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { ShiftAssignmentForm } from './shift-assignment-form';
import { ShiftForm } from './shift-form';
import { AssignmentListPanel, ShiftListPanel } from './shifts-panels';

/** Shift schedule configuration and employee shift assignment management page. */
export default async function ShiftsPage() {
  const user = await requireUser();
  if (!canManageShifts(user)) {
    redirect('/dashboard');
  }

  const token = await getSessionToken();
  const { messages } = await getI18n();
  const t = messages.shifts;

  let loadError: string | null = null;
  const shifts = await apiFetch<ShiftDto[]>('/api/shifts', {}, token).catch(
    () => {
      loadError = t.loadError;
      return [];
    },
  );

  const emptyEmployees: EmployeeListResponse = {
    items: [],
    total: 0,
    page: 1,
    pageSize: 100,
  };
  const [branches, employees, assignments] = await Promise.all([
    apiFetch<BranchListItem[]>('/api/branches', {}, token).catch(() => []),
    apiFetch<EmployeeListResponse>(
      '/api/employees?page=1&pageSize=100',
      {},
      token,
    ).catch(() => emptyEmployees),
    apiFetch<ShiftAssignmentDto[]>('/api/shifts/assignments', {}, token).catch(
      () => [],
    ),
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
        <PanelHeader title={t.createTitle} description={t.createHint} />
        <ShiftForm branches={branches} />
      </Panel>
      <ShiftListPanel shifts={shifts} messages={messages} />
      <Panel className="shift-assignment-panel">
        <PanelHeader title={t.assignTitle} description={t.assignHint} />
        <ShiftAssignmentForm employees={employees.items} shifts={shifts} />
      </Panel>
      <AssignmentListPanel assignments={assignments} messages={messages} />
    </div>
  );
}
