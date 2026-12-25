import { uuidSchema } from '@nawba/shared';

/** What the page shows: one's own register, or an inquiry with names. */
export type Register = { kind: 'mine' } | { kind: 'inquiry'; employeeId: string };

/**
 * Chooses the register from the address. The server decides again: this only
 * avoids asking for something it would refuse.
 */
export function chooseRegister(
  user: { employeeId?: string | null },
  administrator: boolean,
  employee: string | undefined,
): Register | null {
  const id = uuidSchema.safeParse(employee);
  if (administrator && id.success) return { kind: 'inquiry', employeeId: id.data };
  return user.employeeId ? { kind: 'mine' } : null;
}

export function apiPath(register: Register, page: number): string {
  const base =
    register.kind === 'mine' ? 'mine' : `employees/${register.employeeId}`;
  return `/api/file-views/${base}?page=${page}`;
}

export function pageLink(register: Register, page: number): string {
  const employee =
    register.kind === 'inquiry' ? `employee=${register.employeeId}&` : '';
  return `/file-views?${employee}page=${page}`;
}
