import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuditService } from '../audit/audit.service';
import type { AttendanceService } from '../attendance/attendance.service';
import type { AuthUser } from '../common/auth/auth-user';
import type { NotificationsService } from '../notifications/notifications.service';
import type { PrismaService } from '../prisma/prisma.service';
import { CorrectionsService } from './corrections.service';

const ORG_ID = 'org-1';
const BRANCH_ID = 'branch-1';

const employeeRecord = {
  id: 'emp-1',
  fullName: 'Employee One',
  organizationId: ORG_ID,
  branchId: BRANCH_ID,
  status: 'active',
};

const adjustmentRecord = {
  id: 'adj-1',
  organizationId: ORG_ID,
  branchId: BRANCH_ID,
  employeeId: 'emp-1',
  type: 'check_in' as const,
  occurredAt: new Date('2026-11-08T08:00:00.000Z'),
  reason: 'Forgot to scan at the kiosk',
  status: 'pending' as const,
  requestedByUserId: 'user-employee',
  decidedByUserId: null,
  decisionNote: null,
  decidedAt: null,
  createdAt: new Date('2026-11-08T09:00:00.000Z'),
  updatedAt: new Date('2026-11-08T09:00:00.000Z'),
  employee: { fullName: 'Employee One', employeeNumber: 'E-001' },
  branch: { name: 'Main' },
  requestedBy: { fullName: 'Employee One' },
  decidedBy: null,
};

const approvedRecord = {
  ...adjustmentRecord,
  status: 'approved' as const,
  decidedByUserId: 'user-manager',
  decisionNote: 'Approved',
  decidedAt: new Date('2026-11-08T10:00:00.000Z'),
  decidedBy: { fullName: 'Manager One' },
};

const rejectedRecord = {
  ...adjustmentRecord,
  status: 'rejected' as const,
  decidedByUserId: 'user-manager',
  decisionNote: 'Not accepted',
  decidedAt: new Date('2026-11-08T10:00:00.000Z'),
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

const otherBranchManager: AuthUser = {
  userId: 'user-manager-2',
  organizationId: ORG_ID,
  branchId: 'branch-2',
  roles: ['branch_manager'],
};

const hrUser: AuthUser = {
  userId: 'user-hr',
  organizationId: ORG_ID,
  roles: ['hr_manager'],
};

describe('CorrectionsService', () => {
  const adjustmentFindUnique = jest.fn();
  const adjustmentFindMany = jest.fn();
  const adjustmentCount = jest.fn();
  const adjustmentCreate = jest.fn();
  const employeeFindUnique = jest.fn();
  const userFindUnique = jest.fn();
  const txAdjustmentUpdate = jest.fn();
  const txEventCreate = jest.fn();
  const txAuditCreate = jest.fn();
  const transaction = jest.fn();
  const auditRecord = jest.fn();
  const notifyRoles = jest.fn();
  const notifyUser = jest.fn();
  const recalculate = jest.fn();

  const tx = {
    attendanceAdjustment: { update: txAdjustmentUpdate },
    attendanceEvent: { create: txEventCreate },
    auditLog: { create: txAuditCreate },
  };

  const prisma = {
    attendanceAdjustment: {
      findUnique: adjustmentFindUnique,
      findMany: adjustmentFindMany,
      count: adjustmentCount,
      create: adjustmentCreate,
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
  const attendance = { recalculate } as unknown as AttendanceService;

  const service = new CorrectionsService(
    prisma,
    audit,
    notifications,
    attendance,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    employeeFindUnique.mockResolvedValue(employeeRecord);
    adjustmentCreate.mockResolvedValue(adjustmentRecord);
    auditRecord.mockResolvedValue(undefined);
    notifyRoles.mockResolvedValue(undefined);
    notifyUser.mockResolvedValue(undefined);
    recalculate.mockResolvedValue(undefined);
    userFindUnique.mockResolvedValue({ id: 'user-employee' });
    transaction.mockImplementation(
      async (callback: (client: unknown) => Promise<unknown>) =>
        callback(tx),
    );
    txAdjustmentUpdate.mockResolvedValue({});
    txEventCreate.mockResolvedValue({ id: 'event-1' });
    txAuditCreate.mockResolvedValue({});
  });

  it('rejects a correction from an unlinked employee account', async () => {
    await expect(
      service.create(
        {
          type: 'check_in',
          occurredAt: '2026-11-08T08:00:00.000Z',
          reason: 'Forgot to scan at the kiosk',
        },
        { ...employeeUser, employeeId: undefined },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a correction from an inactive employee', async () => {
    employeeFindUnique.mockResolvedValue({
      ...employeeRecord,
      status: 'terminated',
    });

    await expect(
      service.create(
        {
          type: 'check_in',
          occurredAt: '2026-11-08T08:00:00.000Z',
          reason: 'Forgot to scan at the kiosk',
        },
        employeeUser,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('creates a pending correction, audit row, and manager notifications', async () => {
    const result = await service.create(
      {
        type: 'check_in',
        occurredAt: '2026-11-08T08:00:00.000Z',
        reason: 'Forgot to scan at the kiosk',
      },
      employeeUser,
    );

    expect(result.status).toBe('pending');
    expect(adjustmentCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: ORG_ID,
          branchId: BRANCH_ID,
          employeeId: 'emp-1',
          requestedByUserId: 'user-employee',
        }),
      }),
    );
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'attendance.correction.requested',
        entityId: 'adj-1',
      }),
    );
    expect(notifyRoles).toHaveBeenCalledWith(
      expect.objectContaining({
        roleNames: ['branch_manager', 'hr_manager'],
        kind: 'attendance.correction.requested',
      }),
    );
  });

  it('scopes the correction list to the employee own records', async () => {
    adjustmentFindMany.mockResolvedValue([]);
    adjustmentCount.mockResolvedValue(0);

    await service.list({ page: 1, pageSize: 20 }, employeeUser);

    expect(adjustmentFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: ORG_ID,
          employeeId: 'emp-1',
        }),
      }),
    );
  });

  it('blocks an employee from listing a coworker corrections', async () => {
    await expect(
      service.list(
        { page: 1, pageSize: 20, employeeId: 'emp-2' },
        employeeUser,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('scopes a branch manager to their branch', async () => {
    adjustmentFindMany.mockResolvedValue([]);
    adjustmentCount.mockResolvedValue(0);

    await service.list({ page: 1, pageSize: 20 }, branchManager);

    expect(adjustmentFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ branchId: BRANCH_ID }),
      }),
    );
  });

  it('denies a branch manager without a branch', async () => {
    await expect(
      service.list(
        { page: 1, pageSize: 20 },
        {
          userId: 'user-manager',
          organizationId: ORG_ID,
          roles: ['branch_manager'],
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('scopes an organization role to the organization', async () => {
    adjustmentFindMany.mockResolvedValue([]);
    adjustmentCount.mockResolvedValue(0);

    await service.list({ page: 1, pageSize: 20 }, hrUser);

    const where = adjustmentFindMany.mock.calls[0][0].where;
    expect(where.organizationId).toBe(ORG_ID);
    expect(where.branchId).toBeUndefined();
    expect(where.employeeId).toBeUndefined();
  });

  it('returns 404 for an unknown correction', async () => {
    adjustmentFindUnique.mockResolvedValue(null);

    await expect(
      service.decide('adj-missing', { decision: 'approved' }, branchManager),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('denies a manager from another branch', async () => {
    adjustmentFindUnique.mockResolvedValue(adjustmentRecord);

    await expect(
      service.decide(
        'adj-1',
        { decision: 'approved' },
        otherBranchManager,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a decision on a non-pending request', async () => {
    adjustmentFindUnique.mockResolvedValue(approvedRecord);

    await expect(
      service.decide('adj-1', { decision: 'rejected' }, branchManager),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('approves a correction by creating a manual event and recalculating', async () => {
    adjustmentFindUnique
      .mockResolvedValueOnce(adjustmentRecord)
      .mockResolvedValueOnce(approvedRecord);

    const result = await service.decide(
      'adj-1',
      { decision: 'approved', note: 'Approved' },
      branchManager,
    );

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(txEventCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'check_in',
          source: 'manual',
          employeeId: 'emp-1',
          occurredAt: adjustmentRecord.occurredAt,
          createdByUserId: 'user-manager',
        }),
      }),
    );
    expect(txAdjustmentUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'approved' }),
      }),
    );
    expect(txAuditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'attendance.correction.approved',
        }),
      }),
    );
    expect(recalculate).toHaveBeenCalledWith(
      { employeeId: 'emp-1', date: '2026-11-08' },
      branchManager,
    );
    expect(notifyUser).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'attendance.correction.approved',
      }),
    );
    expect(result.status).toBe('approved');
  });

  it('rejects a correction without creating an attendance event', async () => {
    adjustmentFindUnique
      .mockResolvedValueOnce(adjustmentRecord)
      .mockResolvedValueOnce(rejectedRecord);

    const result = await service.decide(
      'adj-1',
      { decision: 'rejected', note: 'Not accepted' },
      branchManager,
    );

    expect(txEventCreate).not.toHaveBeenCalled();
    expect(recalculate).not.toHaveBeenCalled();
    expect(txAdjustmentUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'rejected' }),
      }),
    );
    expect(notifyUser).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'attendance.correction.rejected',
      }),
    );
    expect(result.status).toBe('rejected');
  });

  it('maps a duplicate event conflict to a bad request', async () => {
    adjustmentFindUnique.mockResolvedValue(adjustmentRecord);
    transaction.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicate', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );

    await expect(
      service.decide('adj-1', { decision: 'approved' }, branchManager),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
