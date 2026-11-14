import {
  ForbiddenException,
  type ExecutionContext,
} from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import type { AuthUser } from './auth-user';
import { RolesGuard } from './roles.guard';

function context(user?: AuthUser): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
}

function reflectorWith(roles: string[] | undefined): Reflector {
  return {
    getAllAndOverride: jest.fn().mockReturnValue(roles),
  } as unknown as Reflector;
}

describe('RolesGuard default-deny', () => {
  it('denies a route without policy metadata', () => {
    const guard = new RolesGuard(reflectorWith(undefined));

    expect(() =>
      guard.canActivate(
        context({
          userId: 'user-1',
          organizationId: 'org-1',
          roles: ['super_admin'],
        }),
      ),
    ).toThrow(ForbiddenException);
  });

  it('denies an unauthenticated request', () => {
    const guard = new RolesGuard(reflectorWith(['employee']));

    expect(() => guard.canActivate(context())).toThrow(
      ForbiddenException,
    );
  });

  it('denies a user without the required role', () => {
    const guard = new RolesGuard(reflectorWith(['hr_manager']));

    expect(() =>
      guard.canActivate(
        context({
          userId: 'user-1',
          organizationId: 'org-1',
          roles: ['employee'],
        }),
      ),
    ).toThrow(ForbiddenException);
  });

  it('allows a user with the required role', () => {
    const guard = new RolesGuard(reflectorWith(['hr_manager']));

    expect(
      guard.canActivate(
        context({
          userId: 'user-1',
          organizationId: 'org-1',
          roles: ['hr_manager'],
        }),
      ),
    ).toBe(true);
  });
});
