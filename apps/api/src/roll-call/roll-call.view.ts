import type { AbsenceNote } from '@prisma/client';
import type { RollCallDto, RollCallGroup, RollCallPerson } from '@nawba/shared';
import type { OrganizationDay } from './roll-call.day';

export interface CalledEmployee {
  id: string;
  fullName: string;
  employeeNumber: string;
  departmentId: string | null;
  department: { name: string } | null;
  branch: { id: string; name: string };
}

export interface CalledPerson {
  employee: CalledEmployee;
  state: RollCallPerson['state'];
  arrivedAt: string | null;
}

const emptyTotals = () => ({ expected: 0, present: 0, late: 0, missing: 0 });

/** `present` includes those who came late; `expected` includes those due later. */
function count(totals: ReturnType<typeof emptyTotals>, state: RollCallPerson['state']) {
  if (state === 'off' || state === 'on_leave') return;
  totals.expected += 1;
  if (state === 'present' || state === 'late') totals.present += 1;
  if (state === 'late') totals.late += 1;
  if (state === 'missing') totals.missing += 1;
}

function groupsOf(people: CalledPerson[]): RollCallGroup[] {
  const groups = new Map<string, RollCallGroup>();
  for (const { employee, state } of people) {
    const { departmentId, department, branch } = employee;
    const key = departmentId ?? `branch:${branch.id}`;
    const group = groups.get(key) ?? {
      id: departmentId,
      name: department?.name ?? null,
      branchId: branch.id,
      branchName: branch.name,
      ...emptyTotals(),
    };
    count(group, state);
    groups.set(key, group);
  }
  return [...groups.values()].sort(
    (a, b) =>
      a.branchName.localeCompare(b.branchName) ||
      Number(a.name === null) - Number(b.name === null) ||
      (a.name ?? '').localeCompare(b.name ?? '', undefined, { numeric: true }),
  );
}

/** Counts, groups and people of one day. A note is shown only while it applies. */
export function toRollCall(
  day: OrganizationDay,
  people: CalledPerson[],
  notes: AbsenceNote[],
): RollCallDto {
  const noteOf = new Map(notes.map((note) => [note.employeeId, note]));
  const totals = emptyTotals();
  for (const { state } of people) count(totals, state);
  const sorted = [...people].sort(
    (a, b) =>
      Number(b.state === 'missing') - Number(a.state === 'missing') ||
      a.employee.fullName.localeCompare(b.employee.fullName),
  );
  return {
    date: day.date,
    timezone: day.timezone,
    readAt: day.now.toISOString(),
    open: day.date === day.today,
    totals,
    groups: groupsOf(people),
    people: sorted.map(({ employee, state, arrivedAt }) => {
      const note = state === 'missing' ? noteOf.get(employee.id) : undefined;
      return {
        id: employee.id,
        name: employee.fullName,
        number: employee.employeeNumber,
        groupId: employee.departmentId,
        state,
        arrivedAt,
        absence: note
          ? { reason: note.reason, justified: note.justified, note: note.note }
          : null,
      };
    }),
  };
}
