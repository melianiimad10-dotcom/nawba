import {
  ForbiddenException,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import type { JwtService } from '@nestjs/jwt';
import type { PrismaService } from '../../prisma/prisma.service';
import type { AuthUser } from './auth-user';
import { JwtAuthGuard } from './jwt-auth.guard';

describe('JwtAuthGuard session refresh', () => {
  const verifyAsync = jest.fn();
  const findUnique = jest.fn();
  const jwt = { verifyAsync } as unknown as JwtService;
  const prisma = {
    user: { findUnique },
  } as unknown as PrismaService;
  const guard = new JwtAuthGuard(jwt, prisma);

  let request: {
    headers: { authorization?: string };
    user?: AuthUser;
  };
  let context: ExecutionContext;

  beforeEach(() => {
    jest.clearAllMocks();
    request = { headers: {} };
    context = {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as unknown as ExecutionContext;
  });

  it('rejects a missing bearer token', async () => {
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects an invalid token', async () => {
    request.headers.authorization = 'Bearer bad-token';
    verifyAsync.mockRejectedValue(new Error('invalid'));

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects a missing or inactive user', async () => {
    request.headers.authorization = 'Bearer token';
    verifyAsync.mockResolvedValue({
      sub: 'user-1',
      organizationId: 'org-1',
      roles: ['employee'],
      tokenVersion: 0,
    });

    findUnique.mockResolvedValue(null);
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    findUnique.mockResolvedValue({
      id: 'user-1',
      status: 'inactive',
      organizationId: 'org-1',
      branchId: null,
      employeeId: null,
      tokenVersion: 0,
      userRoles: [],
    });
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects an active user with no roles', async () => {
    request.headers.authorization = 'Bearer token';
    verifyAsync.mockResolvedValue({
      sub: 'user-1',
      organizationId: 'org-1',
      roles: ['employee'],
      tokenVersion: 0,
    });
    findUnique.mockResolvedValue({
      id: 'user-1',
      status: 'active',
      organizationId: 'org-1',
      branchId: null,
      employeeId: null,
      tokenVersion: 0,
      userRoles: [],
    });

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects a token whose version was revoked', async () => {
    request.headers.authorization = 'Bearer token';
    verifyAsync.mockResolvedValue({
      sub: 'user-1',
      organizationId: 'org-1',
      roles: ['employee'],
      tokenVersion: 0,
    });
    findUnique.mockResolvedValue({
      id: 'user-1',
      status: 'active',
      organizationId: 'org-1',
      branchId: null,
      employeeId: null,
      tokenVersion: 1,
      userRoles: [
        {
          organizationId: 'org-1',
          role: { name: 'employee', organizationId: 'org-1' },
        },
      ],
    });

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('ignores role assignments from another organization', async () => {
    request.headers.authorization = 'Bearer token';
    verifyAsync.mockResolvedValue({
      sub: 'user-1',
      organizationId: 'org-1',
      roles: ['super_admin'],
      tokenVersion: 0,
    });
    findUnique.mockResolvedValue({
      id: 'user-1',
      status: 'active',
      organizationId: 'org-1',
      branchId: null,
      employeeId: null,
      tokenVersion: 0,
      userRoles: [
        {
          organizationId: 'org-2',
          role: { name: 'super_admin', organizationId: 'org-2' },
        },
      ],
    });

    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('refreshes identity and roles from the database', async () => {
    request.headers.authorization = 'Bearer token';
    verifyAsync.mockResolvedValue({
      sub: 'user-1',
      organizationId: 'stale-org',
      branchId: 'stale-branch',
      employeeId: 'stale-employee',
      roles: ['employee'],
      tokenVersion: 0,
    });
    findUnique.mockResolvedValue({
      id: 'user-1',
      status: 'active',
      organizationId: 'org-1',
      branchId: 'branch-1',
      employeeId: 'emp-1',
      tokenVersion: 0,
      userRoles: [
        {
          organizationId: 'org-1',
          role: { name: 'branch_manager', organizationId: 'org-1' },
        },
      ],
    });

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'user-1' } }),
    );
    expect(request.user).toEqual({
      userId: 'user-1',
      organizationId: 'org-1',
      branchId: 'branch-1',
      employeeId: 'emp-1',
      roles: ['branch_manager'],
    });
  });
});
