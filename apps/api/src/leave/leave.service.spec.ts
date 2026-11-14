import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/auth/auth-user';
import type { NotificationsService } from '../notifications/notifications.service';
import type { PrismaService } from '../prisma/prisma.service';
import { LeaveService } from './leave.service';

const ORG_ID = 'org-1';
const BRANCH_ID = 'branch-1';

const employeeRecord = {
  id: 'emp-1',
  fullName: 'Employee One',
  organizationId: ORG_ID,
  branchId: BRANCH_ID,
  status: 'active',
};

const leaveType = {
  id: 'type-1',
  organizationId: ORG_ID,
  name: 'Annual leave',
  accrualDays: 30,
};

const requestRecord = {
  id: 'leave-1',
  organizationId: ORG_ID,
  branchId: BRANCH_ID,
  employeeId: 'emp-1',
  leaveTypeId: 'type-1',
  startDate: new Date('2026-11-10T00:00:00.000Z'),
  endDate: new Date('2026-11-12T00:00:00.000Z'),
  days: 3,
  reason: 'Family trip',
  status: 'pending' as const,
  requestedByUserId: 'user-employee',
  decidedByUserId: null,
  decisionNote: null,
  decidedAt: null,
  createdAt: new Date('2026-11-01T09:00:00.000Z'),
  updatedAt: new Date('2026-11-01T09:00:00.000Z'),
  employee: { fullName: 'Employee One', employeeNumber: 'E-001' },
  branch: { name: 'Main' },
  leaveType: { name: 'Annual leave' },
  requestedBy: { fullName: 'Employee One' },
  decidedBy: null,
};

const approvedRecord = {
  ...requestRecord,
  status: 'approved' as const,
  decidedByUserId: 'user-manager',
  decisionNote: 'Approved',
  decidedAt: new Date('2026-11-02T09:00:00.000Z'),
  decidedBy: { fullName: 'Manager One' },
};

const employeeUser: AuthUser = {
  userId: 'user-employee',
  organizationId: ORG_ID,
  branchId: BRANCH_ID,
  employeeId: 'emp-1',
  roles: ['employee'],
};

const branchManager: AuthUser = {
  userId: 'user-manager',
  organizationId: ORG_ID,
  branchId: BRANCH_ID,
  roles: ['branch_manager'],
};

const hrUser: AuthUser = {
  userId: 'user-hr',
  organizationId: ORG_ID,
  roles: ['hr_manager'],
};

const createInput = {
  leaveTypeId: 'type-1',
  startDate: '2026-11-10',
  endDate: '2026-11-12',
  reason: 'Family trip',
};

describe('LeaveService', () => {
  const leaveTypeFindUnique = jest.fn();
  const leaveRequestFindFirst = jest.fn();
  const leaveRequestFindUnique = jest.fn();
  const leaveRequestFindMany = jest.fn();
  const leaveRequestCount = jest.fn();
  const leaveRequestCreate = jest.fn();
  const balanceFindUnique = jest.fn();
  const balanceFindMany = jest.fn();
  const balanceCreate = jest.fn();
  const employeeFindUnique = jest.fn();
  const txRequestUpdate = jest.fn();
  const txBalanceUpdate = jest.fn();
  const txAuditCreate = jest.fn();
  const transaction = jest.fn();
  const auditRecord = jest.fn();
  const notifyRoles = jest.fn();
  const notifyUser = jest.fn();
  const userFindUnique = jest.fn();

  const tx = {
    leaveRequest: { update: txRequestUpdate },
    leaveBalance: { update: txBalanceUpdate },
    auditLog: { create: txAuditCreate },
  };

  const prisma = {
    leaveType: { findUnique: leaveTypeFindUnique },
    leaveRequest: {
      findFirst: leaveRequestFindFirst,
      findUnique: leaveRequestFindUnique,
      findMany: leaveRequestFindMany,
      count: leaveRequestCount,
      create: leaveRequestCreate,
    },
    leaveBalance: {
      findUnique: balanceFindUnique,
      findMany: balanceFindMany,
      create: balanceCreate,
    },
    employee: { findUnique: employeeFindUnique },
    user: { findUnique: userFindUnique },
    $transaction: transaction,
  } as unknown as PrismaService;

  const audit = { record: auditRecord } as unknown as AuditService;
  const notifications = {
    createForRoles: notifyRoles,
    createForUser: notifyUser,
  } as unknown as NotificationsService;

  const service = new LeaveService(prisma, audit, notifications);

  beforeEach(() => {
    jest.clearAllMocks();
    employeeFindUnique.mockResolvedValue(employeeRecord);
    leaveTypeFindUnique.mockResolvedValue(leaveType);
    leaveRequestFindFirst.mockResolvedValue(null);
    balanceFindUnique.mockResolvedValue({
      id: 'bal-1',
      entitledDays: 30,
      usedDays: 0,
    });
    leaveRequestCreate.mockResolvedValue(requestRecord);
    balanceCreate.mockResolvedValue({});
    auditRecord.mockResolvedValue(undefined);
    notifyRoles.mockResolvedValue(undefined);
    notifyUser.mockResolvedValue(undefined);
    userFindUnique.mockResolvedValue({ id: 'user-employee' });
    transaction.mockImplementation(
      async (callback: (client: unknown) => Promise<unknown>) =>
        callback(tx),
    );
    txRequestUpdate.mockResolvedValue({});
    txBalanceUpdate.mockResolvedValue({});
    txAuditCreate.mockResolvedValue({});
  });

  it('rejects a request without an employee link', async () => {
    await expect(
      service.createRequest(createInput, {
        ...employeeUser,
        employeeId: undefined,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a leave type from another organization', async () => {
    leaveTypeFindUnique.mockResolvedValue({
      ...leaveType,
      organizationId: 'org-2',
    });

    await expect(
      service.createRequest(createInput, employeeUser),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects an overlapping leave request', async () => {
    leaveRequestFindFirst.mockResolvedValue({ id: 'leave-existing' });

    await expect(
      service.createRequest(createInput, employeeUser),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a request that exceeds the remaining balance', async () => {
    balanceFindUnique.mockResolvedValue({
      id: 'bal-1',
      entitledDays: 4,
      usedDays: 2,
    });

    await expect(
      service.createRequest(createInput, employeeUser),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('creates a balance row when the employee has none', async () => {
    balanceFindUnique.mockResolvedValue(null);

    const result = await service.createRequest(createInput, employeeUser);

    expect(balanceCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          employeeId: 'emp-1',
          leaveTypeId: 'type-1',
          year: 2026,
          entitledDays: 30,
        }),
      }),
    );
    expect(result.days).toBe(3);
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'leave.requested' }),
    );
    expect(notifyRoles).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'leave.requested' }),
    );
  });

  it('scopes the request list to the employee own records', async () => {
    leaveRequestFindMany.mockResolvedValue([]);
    leaveRequestCount.mockResolvedValue(0);

    await service.listRequests({ page: 1, pageSize: 20 }, employeeUser);

    expect(leaveRequestFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ employeeId: 'emp-1' }),
      }),
    );
  });

  it('blocks an employee from listing a coworker requests', async () => {
    await expect(
      service.listRequests(
        { page: 1, pageSize: 20, employeeId: 'emp-2' },
        employeeUser,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('scopes a branch manager request list to their branch', async () => {
    leaveRequestFindMany.mockResolvedValue([]);
    leaveRequestCount.mockResolvedValue(0);

    await service.listRequests({ page: 1, pageSize: 20 }, branchManager);

    expect(leaveRequestFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ branchId: BRANCH_ID }),
      }),
    );
  });

  it('denies a branch manager without a branch', async () => {
    await expect(
      service.listRequests(
        { page: 1, pageSize: 20 },
        {
          userId: 'user-manager',
          organizationId: ORG_ID,
          roles: ['branch_manager'],
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('denies a manager deciding another branch request', async () => {
    leaveRequestFindUnique.mockResolvedValue({
      ...requestRecord,
      branchId: 'branch-2',
    });

    await expect(
      service.decide('leave-1', { decision: 'approved' }, branchManager),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a decision on a non-pending request', async () => {
    leaveRequestFindUnique.mockResolvedValue(approvedRecord);

    await expect(
      service.decide('leave-1', { decision: 'rejected' }, branchManager),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects approval when the balance is no longer sufficient', async () => {
    leaveRequestFindUnique.mockResolvedValue(requestRecord);
    balanceFindUnique.mockResolvedValue({
      id: 'bal-1',
      entitledDays: 4,
      usedDays: 2,
    });

    await expect(
      service.decide('leave-1', { decision: 'approved' }, branchManager),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('approves a request and increments the used balance transactionally', async () => {
    leaveRequestFindUnique
      .mockResolvedValueOnce(requestRecord)
      .mockResolvedValueOnce(approvedRecord);

    const result = await service.decide(
      'leave-1',
      { decision: 'approved', note: 'Approved' },
      branchManager,
    );

    expect(txRequestUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'approved' }),
      }),
    );
    expect(txBalanceUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { usedDays: { increment: 3 } },
      }),
    );
    expect(txAuditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'leave.approved' }),
      }),
    );
    expect(notifyUser).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'leave.approved' }),
    );
    expect(result.status).toBe('approved');
  });

  it('returns balances for the employee own records only', async () => {
    balanceFindMany.mockResolvedValue([
      {
        id: 'bal-1',
        leaveTypeId: 'type-1',
        year: 2026,
        entitledDays: 30,
        usedDays: 5,
        leaveType: { name: 'Annual leave' },
      },
    ]);

    const result = await service.balances(employeeUser);

    expect(result).toEqual([
      {
        id: 'bal-1',
        leaveTypeId: 'type-1',
        leaveTypeName: 'Annual leave',
        year: 2026,
        entitledDays: 30,
        usedDays: 5,
        remainingDays: 25,
      },
    ]);
    expect(balanceFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ employeeId: { in: ['emp-1'] } }),
      }),
    );
  });

  it('blocks an employee from reading a coworker balances', async () => {
    await expect(
      service.balances(employeeUser, 'emp-2'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('blocks a branch manager from reading another branch balances', async () => {
    employeeFindUnique.mockResolvedValue({
      ...employeeRecord,
      branchId: 'branch-2',
    });

    await expect(
      service.balances(branchManager, 'emp-2'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('returns 404 for an employee outside the organization', async () => {
    employeeFindUnique.mockResolvedValue({
      ...employeeRecord,
      organizationId: 'org-2',
    });

    await expect(
      service.balances(hrUser, 'emp-2'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
