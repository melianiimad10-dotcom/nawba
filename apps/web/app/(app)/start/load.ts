import type { OrganizationSetup, QrCodeDto, UserListResponse } from '@nawba/shared';
import { apiFetch } from '@/lib/api';

const orNull = <T>(path: string, token: string | undefined) =>
  apiFetch<T>(path, {}, token).catch(() => null);

/** What the organization already has. Nothing here is remembered progress. */
export const loadSetup = (token: string | undefined) =>
  orNull<OrganizationSetup>('/api/organizations/setup', token);

export interface ArrivalWays {
  codes: number | null;
  /** Text, because only the first hundred accounts are read. */
  accounts: string | null;
}

/** Codes and accounts that already let people record their arrival. */
export async function loadWays(token: string | undefined): Promise<ArrivalWays> {
  const [codes, users] = await Promise.all([
    orNull<QrCodeDto[]>('/api/qr-codes', token),
    orNull<UserListResponse>('/api/users?page=1&pageSize=100', token),
  ]);
  const linked = users?.items.filter(({ employeeId }) => employeeId).length;
  return {
    codes: codes ? codes.filter(({ id, status }) => id && status === 'active').length : null,
    accounts: users ? `${linked}${users.total > users.items.length ? '+' : ''}` : null,
  };
}
