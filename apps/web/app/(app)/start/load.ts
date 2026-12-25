import type {
  AttendanceEventDto,
  BranchListItem,
  EmployeeListResponse,
  QrCodeDto,
  ShiftDto,
  UserListResponse,
} from '@nawba/shared';
import { apiFetch } from '@/lib/api';
import type { StartFacts } from './steps';

export interface StartData extends StartFacts {
  codes: number | null;
  /** Text, because only the first hundred accounts are read. */
  accounts: string | null;
  schedules: number | null;
}

const DAY_MS = 86_400_000;

/** Reads what the organization already has. Nothing here is remembered progress. */
export async function loadStart(token: string | undefined, timeZone: string): Promise<StartData> {
  const load = <T>(path: string) => apiFetch<T>(path, {}, token).catch(() => null);
  const day = (at: number) => new Intl.DateTimeFormat('sv-SE', { timeZone }).format(at);
  const now = Date.now();
  const week = `from=${day(now - 6 * DAY_MS)}&to=${day(now)}`;
  const [branches, people, codes, users, shifts, events] = await Promise.all([
    load<BranchListItem[]>('/api/branches'),
    load<EmployeeListResponse>('/api/employees?page=1&pageSize=1&status=active'),
    load<QrCodeDto[]>('/api/qr-codes'),
    load<UserListResponse>('/api/users?page=1&pageSize=100'),
    load<ShiftDto[]>('/api/shifts'),
    load<AttendanceEventDto[]>(`/api/attendance/events?${week}`),
  ]);
  const groups = await Promise.all(
    (branches ?? []).map(({ id }) => load<unknown[]>(`/api/departments?branchId=${id}`)),
  );
  const linked = users?.items.filter(({ employeeId }) => employeeId).length;
  return {
    places: branches?.length ?? null,
    groups:
      !branches || groups.includes(null)
        ? null
        : groups.reduce((sum, list) => sum + (list?.length ?? 0), 0),
    people: people?.total ?? null,
    arrivals: events ? events.some(({ type }) => type === 'check_in') : null,
    codes: codes ? codes.filter(({ id, status }) => id && status === 'active').length : null,
    accounts: users ? `${linked}${users.total > users.items.length ? '+' : ''}` : null,
    schedules: shifts?.length ?? null,
  };
}
