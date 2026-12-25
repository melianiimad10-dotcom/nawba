import {
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/auth/auth-user';
import type { FileViewRecorder } from '../file-views/file-view-recorder.service';
import type { PrismaService } from '../prisma/prisma.service';
import { EmployeesService } from './employees.service';

const employeeRecord = {
  id: 'emp-1',
  organizationId: 'org-1',
  branchId: 'branch-1',
  employeeNumber: 'E-001',
  fullName: 'Employee One',
};

const managedEmployeeRecord = {
  id: 'emp-1',
  organizationId: 'org-1',
  branchId: 'branch-1',
  departmentId: null,
  fullName: 'Employee One',
  email: null,
  phone: null,
  jobTitle: null,
  employmentType: 'full_time',
  status: 'active',
  startDate: new Date('2026-01-01T00:00:00.000Z'),
};

const employeeUser: AuthUser = {
  userId: 'user-1',
  organizationId: 'org-1',
  branchId: 'branch-1',
  employeeId: 'emp-1',
  roles: ['employee'],
};

const managerUser: AuthUser = {
  userId: 'user-2',
  organizationId: 'org-1',
  branchId: 'branch-1',
  roles: ['branch_manager'],
};

const hrUser: AuthUser = {
  userId: 'user-3',
  organizationId: 'org-1',
  roles: ['hr_manager'],
};

const validEmployeeInput = {
  organizationId: 'org-1',
  branchId: 'branch-1',
  employeeNumber: 'E-100',
  fullName: 'New Employee',
  employmentType: 'full_time' as const,
  startDate: '2026-01-01',
};

describe('EmployeesService access control', () => {
  const findMany = jest.fn();
  const findUnique = jest.fn();
  const create = jest.fn();
  const update = jest.fn();
  const count = jest.fn();
  const branchFindUnique = jest.fn();
  const departmentFindUnique = jest.fn();
  const userFindUnique = jest.fn();
  const userUpdate = jest.fn();
  const auditRecord = jest.fn();
  const auditCreate = jest.fn();

  const prisma = {
    employee: { findMany, findUnique, create, update, count },
    branch: { findUnique: branchFindUnique },
    department: { findUnique: departmentFindUnique },
    user: { findUnique: userFindUnique, update: userUpdate },
    $transaction: (callback: (tx: unknown) => Promise<unknown>) => callback({
      $queryRaw: jest.fn().mockResolvedValue([]),
      employee: { findUnique, update },
      user: { findUnique: userFindUnique, update: userUpdate },
      auditLog: { create: auditCreate },
    }),
  } as unknown as PrismaService;
  const audit = { record: auditRecord } as unknown as AuditService;
  const fileViews = {
    record: jest.fn(),
    recordWithin: jest.fn(),
  } as unknown as FileViewRecorder;
  const service = new EmployeesService(prisma, audit, fileViews);

  beforeEach(() => {
    jest.clearAllMocks();
    count.mockResolvedValue(0);
    auditRecord.mockResolvedValue(undefined);
    userFindUnique.mockResolvedValue(null);
    userUpdate.mockResolvedValue({});
  });

  it('blocks employees from listing the directory', async () => {
    await expect(
      service.findAll({ page: 1, pageSize: 25 }, employeeUser),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows an employee to read their own record', async () => {
    findUnique.mockResolvedValue(employeeRecord);

    await expect(
      service.findOne('emp-1', employeeUser),
    ).resolves.toEqual(employeeRecord);
  });

  it('blocks an employee from reading a coworker', async () => {
    findUnique.mockResolvedValue({ ...employeeRecord, id: 'emp-2' });

    await expect(
      service.findOne('emp-2', employeeUser),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows a branch manager to list their branch with pagination', async () => {
    findMany.mockResolvedValue([]);
    count.mockResolvedValue(0);

    const result = await service.findAll(
      { page: 1, pageSize: 25 },
      managerUser,
    );

    expect(result).toEqual({
      items: [],
      total: 0,
      page: 1,
      pageSize: 25,
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: 'org-1', branchId: 'branch-1' },
        skip: 0,
        take: 25,
      }),
    );
  });

  it('paginates and searches within organization scope', async () => {
    findMany.mockResolvedValue([]);
    count.mockResolvedValue(41);

    const result = await service.findAll(
      { page: 2, pageSize: 20, search: 'ali' },
      hrUser,
    );

    expect(result).toEqual({
      items: [],
      total: 41,
      page: 2,
      pageSize: 20,
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 20,
        take: 20,
        where: expect.objectContaining({
          organizationId: 'org-1',
          OR: expect.any(Array),
        }),
      }),
    );
  });

  it('rejects a branch from another organization', async () => {
    branchFindUnique.mockResolvedValue({
      id: 'branch-1',
      organizationId: 'org-2',
    });

    await expect(
      service.create(validEmployeeInput, managerUser),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects a department from another branch', async () => {
    branchFindUnique.mockResolvedValue({
      id: 'branch-1',
      organizationId: 'org-1',
    });
    departmentFindUnique.mockResolvedValue({
      id: 'dept-1',
      organizationId: 'org-1',
      branchId: 'branch-2',
    });

    await expect(
      service.create(
        { ...validEmployeeInput, departmentId: 'dept-1' },
        managerUser,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('creates an employee when branch and department belong to the tenant', async () => {
    branchFindUnique.mockResolvedValue({
      id: 'branch-1',
      organizationId: 'org-1',
    });
    departmentFindUnique.mockResolvedValue({
      id: 'dept-1',
      organizationId: 'org-1',
      branchId: 'branch-1',
    });
    create.mockResolvedValue({
      id: 'emp-9',
      organizationId: 'org-1',
      branchId: 'branch-1',
      employeeNumber: 'E-100',
      fullName: 'New Employee',
    });

    await expect(
      service.create(
        { ...validEmployeeInput, departmentId: 'dept-1' },
        managerUser,
      ),
    ).resolves.toEqual(
      expect.objectContaining({ id: 'emp-9' }),
    );
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'employee.created' }),
    );
  });

  it('denies profile updates to employee accounts', async () => {
    await expect(
      service.update('emp-1', { jobTitle: 'Lead' }, employeeUser),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows a branch manager to update an employee in their branch', async () => {
    findUnique.mockResolvedValue(managedEmployeeRecord);
    update.mockResolvedValue({
      ...managedEmployeeRecord,
      jobTitle: 'Lead',
    });

    const result = await service.update(
      'emp-1',
      { jobTitle: 'Lead' },
      managerUser,
    );

    expect(result.jobTitle).toBe('Lead');
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { jobTitle: 'Lead' },
      }),
    );
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'employee.updated' }),
    );
  });

  it('blocks a branch manager from updating another branch', async () => {
    findUnique.mockResolvedValue({
      ...managedEmployeeRecord,
      branchId: 'branch-2',
    });

    await expect(
      service.update('emp-1', { jobTitle: 'Lead' }, managerUser),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('blocks a branch manager from transferring outside their branch', async () => {
    findUnique.mockResolvedValue(managedEmployeeRecord);

    await expect(
      service.transfer('emp-1', { branchId: 'branch-2' }, managerUser),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows HR to transfer an employee and audits the move', async () => {
    findUnique.mockResolvedValue(managedEmployeeRecord);
    branchFindUnique.mockResolvedValue({
      id: 'branch-2',
      organizationId: 'org-1',
    });
    update.mockResolvedValue({
      ...managedEmployeeRecord,
      branchId: 'branch-2',
      departmentId: null,
    });

    const result = await service.transfer(
      'emp-1',
      { branchId: 'branch-2' },
      hrUser,
    );

    expect(result.branchId).toBe('branch-2');
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'employee.transferred' }),
    );
  });

  it('rejects a transfer to a department outside the target branch', async () => {
    findUnique.mockResolvedValue(managedEmployeeRecord);
    branchFindUnique.mockResolvedValue({
      id: 'branch-2',
      organizationId: 'org-1',
    });
    departmentFindUnique.mockResolvedValue({
      id: 'dept-1',
      organizationId: 'org-1',
      branchId: 'branch-1',
    });

    await expect(
      service.transfer(
        'emp-1',
        { branchId: 'branch-2', departmentId: 'dept-1' },
        hrUser,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('revokes a linked account when the employee is suspended', async () => {
    findUnique.mockResolvedValue(managedEmployeeRecord);
    update.mockResolvedValue({
      ...managedEmployeeRecord,
      status: 'suspended',
    });
    userFindUnique.mockResolvedValue({
      id: 'user-1',
      organizationId: 'org-1',
      employeeId: 'emp-1',
      userRoles: [{ role: { name: 'employee' } }],
    });

    await service.setStatus(
      'emp-1',
      { status: 'suspended', reason: 'Investigation' },
      managerUser,
    );

    expect(userUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'user-1' },
        data: expect.objectContaining({
          status: 'inactive',
          tokenVersion: { increment: 1 },
        }),
      }),
    );
    expect(auditCreate).toHaveBeenCalledWith({
      data:
      expect.objectContaining({
        action: 'employee.status.changed',
        reason: 'Investigation',
      }),
    });
  });

  it('denies a status change that would deactivate a linked super administrator', async () => {
    findUnique.mockResolvedValue(managedEmployeeRecord);
    userFindUnique.mockResolvedValue({
      id: 'linked-admin',
      employeeId: managedEmployeeRecord.id,
      organizationId: managedEmployeeRecord.organizationId,
      userRoles: [{ role: { name: 'super_admin' } }],
    });
    await expect(service.setStatus('emp-1', {
      status: 'suspended', reason: 'Status review',
    }, managerUser)).rejects.toBeInstanceOf(ForbiddenException);
    expect(update).not.toHaveBeenCalled();
    expect(userUpdate).not.toHaveBeenCalled();
    expect(auditRecord).not.toHaveBeenCalled();
    expect(auditCreate).not.toHaveBeenCalled();
  });

  it('does not deactivate the linked account when reactivated', async () => {
    findUnique.mockResolvedValue({
      ...managedEmployeeRecord,
      status: 'suspended',
    });
    update.mockResolvedValue({
      ...managedEmployeeRecord,
      status: 'active',
    });
    userFindUnique.mockResolvedValue({ id: 'user-1' });

    await service.setStatus('emp-1', { status: 'active' }, hrUser);

    expect(userUpdate).not.toHaveBeenCalled();
  });
});
