import { ForbiddenException } from '@nestjs/common';
import {
  assertEmployeeReadAccess,
  canViewEmployeeDirectory,
  isEmployeeOnly,
  resolveAccessScope,
} from './access';
import type { AuthUser } from './auth-user';

const employeeRecord = {
  id: '00000000-0000-0000-0000-000000000401',
  organizationId: '00000000-0000-0000-0000-000000000001',
  branchId: '00000000-0000-0000-0000-000000000101',
};

function user(overrides: Partial<AuthUser>): AuthUser {
  return {
    userId: 'user-1',
    organizationId: employeeRecord.organizationId,
    roles: ['employee'],
    ...overrides,
  };
}

describe('employee and attendance authorization helpers', () => {
  it('allows an employee to read their own record', () => {
    expect(() =>
      assertEmployeeReadAccess(
        user({ employeeId: employeeRecord.id }),
        employeeRecord,
      ),
    ).not.toThrow();
  });

  it('denies an employee reading a coworker', () => {
    expect(() =>
      assertEmployeeReadAccess(
        user({ employeeId: '00000000-0000-0000-0000-000000000999' }),
        employeeRecord,
      ),
    ).toThrow(ForbiddenException);
  });

  it('allows a branch manager in the same branch', () => {
    expect(() =>
      assertEmployeeReadAccess(
        user({
          roles: ['branch_manager'],
          branchId: employeeRecord.branchId,
        }),
        employeeRecord,
      ),
    ).not.toThrow();
  });

  it('denies a branch manager in another branch', () => {
    expect(() =>
      assertEmployeeReadAccess(
        user({
          roles: ['branch_manager'],
          branchId: '00000000-0000-0000-0000-000000000999',
        }),
        employeeRecord,
      ),
    ).toThrow(ForbiddenException);
  });

  it('allows HR and company admins organization-wide', () => {
    expect(() =>
      assertEmployeeReadAccess(
        user({ roles: ['hr_manager'] }),
        employeeRecord,
      ),
    ).not.toThrow();
    expect(() =>
      assertEmployeeReadAccess(
        user({ roles: ['company_admin'] }),
        employeeRecord,
      ),
    ).not.toThrow();
  });

  it('denies accountants the employee directory', () => {
    expect(
      canViewEmployeeDirectory(user({ roles: ['accountant'] })),
    ).toBe(false);
  });

  it('detects employee-only users', () => {
    expect(isEmployeeOnly(user({ roles: ['employee'] }))).toBe(true);
    expect(
      isEmployeeOnly(user({ roles: ['employee', 'branch_manager'] })),
    ).toBe(false);
  });

  it('denies unknown roles instead of guessing a scope', () => {
    expect(() =>
      resolveAccessScope(user({ roles: ['custom_role'] })),
    ).toThrow(ForbiddenException);
  });

  it('resolves multi-role users to the highest explicit scope', () => {
    expect(
      resolveAccessScope(user({ roles: ['employee', 'accountant'] })),
    ).toBe('organization');
    expect(
      resolveAccessScope(
        user({ roles: ['branch_manager', 'company_admin'] }),
      ),
    ).toBe('organization');
  });

  it('resolves branch managers and employees to narrow scopes', () => {
    expect(
      resolveAccessScope(user({ roles: ['branch_manager'] })),
    ).toBe('branch');
    expect(resolveAccessScope(user({ roles: ['employee'] }))).toBe('self');
  });

  it('denies a branch-scoped user without a branch', () => {
    expect(() =>
      assertEmployeeReadAccess(
        user({ roles: ['branch_manager'], branchId: undefined }),
        employeeRecord,
      ),
    ).toThrow(ForbiddenException);
  });
});
