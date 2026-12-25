import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import type { AuthUser } from '../common/auth/auth-user';
import type { PrismaService } from '../prisma/prisma.service';
import { UsersService } from './users.service';

const ORG_ID = '00000000-0000-0000-0000-000000000001';

const companyAdmin: AuthUser = {
  userId: 'admin-1',
  organizationId: ORG_ID,
  roles: ['company_admin'],
};

const userRecord = {
  id: 'user-2',
  organizationId: ORG_ID,
  email: 'user@example.com',
  fullName: 'User Two',
  status: 'active',
  branchId: 'branch-1',
  employeeId: null,
  lastLoginAt: new Date('2026-11-08T10:00:00.000Z'),
  createdAt: new Date('2026-11-01T10:00:00.000Z'),
  branch: { id: 'branch-1', name: 'Main' },
  employee: null,
  userRoles: [{ role: { name: 'employee' } }],
};

describe('UsersService account lifecycle', () => {
  const userFindMany = jest.fn();
  const userFindUnique = jest.fn();
  const userCount = jest.fn();
  const userCreate = jest.fn();
  const userUpdate = jest.fn();
  const roleFindMany = jest.fn();
  const branchFindUnique = jest.fn();
  const employeeFindUnique = jest.fn();
  const userRoleCreateMany = jest.fn();
  const userRoleDeleteMany = jest.fn();
  const resetUpdateMany = jest.fn();
  const resetCreate = jest.fn();
  const transaction = jest.fn();
  const auditCreate = jest.fn();
  const notificationCreate = jest.fn();

  const prisma = {
    user: {
      findMany: userFindMany,
      findUnique: userFindUnique,
      count: userCount,
      create: userCreate,
      update: userUpdate,
    },
    role: { findMany: roleFindMany },
    branch: { findUnique: branchFindUnique },
    employee: { findUnique: employeeFindUnique },
    userRole: {
      createMany: userRoleCreateMany,
      deleteMany: userRoleDeleteMany,
    },
    passwordResetToken: {
      updateMany: resetUpdateMany,
      create: resetCreate,
    },
    $transaction: transaction,
  } as unknown as PrismaService;

  const service = new UsersService(prisma);

  beforeEach(() => {
    jest.resetAllMocks();
    userUpdate.mockResolvedValue(userRecord);
    transaction.mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) =>
        callback({
          $queryRaw: jest.fn().mockResolvedValue([]),
          user: { findUnique: userFindUnique, create: userCreate, update: userUpdate },
          role: { findMany: roleFindMany },
          branch: { findUnique: branchFindUnique },
          employee: { findUnique: employeeFindUnique },
          userRole: {
            createMany: userRoleCreateMany,
            deleteMany: userRoleDeleteMany,
          },
          auditLog: { create: auditCreate },
          notification: { create: notificationCreate },
          passwordResetToken: {
            updateMany: resetUpdateMany,
            create: resetCreate,
          },
        }),
    );
  });

  it('lists users within the organization with mapped roles', async () => {
    userFindMany.mockResolvedValue([userRecord]);
    userCount.mockResolvedValue(1);

    const result = await service.findAll(
      { page: 1, pageSize: 20 },
      companyAdmin,
    );

    expect(result.total).toBe(1);
    expect(result.items[0]).toMatchObject({
      id: 'user-2',
      roles: ['employee'],
    });
    expect(userFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: ORG_ID },
        skip: 0,
        take: 20,
      }),
    );
  });

  it('denies reading a user from another organization', async () => {
    userFindUnique.mockResolvedValue({
      ...userRecord,
      organizationId: 'org-2',
    });

    await expect(
      service.findOne('user-2', companyAdmin),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a duplicate email on account creation', async () => {
    userFindUnique.mockResolvedValue({ id: 'existing-user' });

    await expect(
      service.create(
        {
          organizationId: ORG_ID,
          email: 'user@example.com',
          fullName: 'User Two',
          roleNames: ['employee'],
        },
        companyAdmin,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('prevents a company admin from assigning super_admin', async () => {
    userFindUnique.mockResolvedValue(null);

    await expect(
      service.create(
        {
          organizationId: ORG_ID,
          email: 'user@example.com',
          fullName: 'User Two',
          roleNames: ['super_admin'],
        },
        companyAdmin,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('creates a user, binds the tenant role, and returns a temporary password', async () => {
    userFindUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(userRecord);
    branchFindUnique.mockResolvedValue({
      id: 'branch-1',
      organizationId: ORG_ID,
    });
    roleFindMany.mockResolvedValue([
      { id: 'role-employee', name: 'employee' },
    ]);
    userCreate.mockResolvedValue({ id: 'user-2' });
    userRoleCreateMany.mockResolvedValue({ count: 1 });

    const result = await service.create(
      {
        organizationId: ORG_ID,
        branchId: 'branch-1',
        email: 'User@Example.com',
        fullName: 'User Two',
        roleNames: ['employee'],
      },
      companyAdmin,
    );

    expect(result.user.id).toBe('user-2');
    expect(result.temporaryPassword).toEqual(expect.any(String));
    expect(userCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: 'user@example.com',
          organizationId: ORG_ID,
        }),
      }),
    );
    expect(userRoleCreateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [
          {
            userId: 'user-2',
            roleId: 'role-employee',
            organizationId: ORG_ID,
          },
        ],
      }),
    );
  });

  const managementActions: Array<[string, (actor: AuthUser) => Promise<unknown>]> = [
    ['update profile', (actor) => service.update('user-2', { fullName: 'New name' }, actor)],
    ['activate', (actor) => service.setStatus('user-2', 'active', actor)],
    ['deactivate', (actor) => service.setStatus('user-2', 'inactive', actor)],
    ['replace roles', (actor) => service.replaceRoles('user-2', { roleNames: ['employee'] }, actor)],
    ['issue password reset', (actor) => service.createPasswordResetToken('user-2', actor)],
  ];

  it.each(managementActions)('protects a super administrator from company-admin action: %s', async (_, act) => {
    userFindUnique.mockResolvedValue({
      ...userRecord,
      userRoles: [...userRecord.userRoles, { role: { name: 'super_admin' } }],
    });
    roleFindMany.mockResolvedValue([{ id: 'role-employee', name: 'employee' }]);
    await expect(act(companyAdmin)).rejects.toBeInstanceOf(ForbiddenException);
    expect(userUpdate).not.toHaveBeenCalled();
    expect(userRoleDeleteMany).not.toHaveBeenCalled();
    expect(resetCreate).not.toHaveBeenCalled();
  });

  it.each(managementActions)('allows a global administrator to manage another super administrator: %s', async (_, act) => {
    userFindUnique.mockResolvedValue({
      ...userRecord,
      organizationId: 'org-2',
      userRoles: [{ role: { name: 'super_admin' } }],
    });
    roleFindMany.mockResolvedValue([{ id: 'role-employee', name: 'employee' }]);
    await expect(act({ ...companyAdmin, roles: ['super_admin'] })).resolves.toBeDefined();
  });

  it('retires outstanding reset tokens when an account gains global privileges', async () => {
    userFindUnique.mockResolvedValue(userRecord);
    roleFindMany.mockResolvedValue([{ id: 'role-super-admin', name: 'super_admin' }]);
    await service.replaceRoles('user-2', { roleNames: ['super_admin'] }, {
      ...companyAdmin, roles: ['super_admin'],
    });
    expect(resetUpdateMany).toHaveBeenCalledWith({
      where: { userId: 'user-2', usedAt: null },
      data: { usedAt: expect.any(Date) },
    });
  });

  it('prevents an administrator from deactivating themselves', async () => {
    userFindUnique.mockResolvedValue({
      ...userRecord,
      id: 'admin-1',
      organizationId: ORG_ID,
    });

    await expect(
      service.setStatus('admin-1', 'inactive', companyAdmin),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(userUpdate).not.toHaveBeenCalled();
  });

  it('deactivates another account and revokes existing sessions', async () => {
    userFindUnique.mockResolvedValue(userRecord);

    await service.setStatus('user-2', 'inactive', companyAdmin);

    expect(userUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'inactive',
          tokenVersion: { increment: 1 },
        }),
      }),
    );
  });

  it('prevents an administrator from changing their own roles', async () => {
    userFindUnique.mockResolvedValue({
      ...userRecord,
      id: 'admin-1',
      organizationId: ORG_ID,
    });

    await expect(
      service.replaceRoles(
        'admin-1',
        { roleNames: ['employee'] },
        companyAdmin,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('issues a single-use password reset token', async () => {
    userFindUnique.mockResolvedValue(userRecord);
    resetUpdateMany.mockResolvedValue({ count: 0 });
    resetCreate.mockResolvedValue({});

    const result = await service.createPasswordResetToken(
      'user-2',
      companyAdmin,
    );

    expect(result.token.length).toBeGreaterThanOrEqual(32);
    expect(result.expiresAt).toEqual(expect.any(String));
    expect(resetCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ userId: 'user-2' }),
      }),
    );
  });
});
