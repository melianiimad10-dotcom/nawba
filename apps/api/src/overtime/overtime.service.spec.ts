import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/auth/auth-user';
import type { NotificationsService } from '../notifications/notifications.service';
import type { PrismaService } from '../prisma/prisma.service';
import { OvertimeService } from './overtime.service';

const ORG_ID = 'org-1';
const BRANCH_ID = 'branch-1';

const employeeRecord = {
  id: 'emp-1',
  fullName: 'Employee One',
  organizationId: ORG_ID,
  branchId: BRANCH_ID,
  status: 'active',
};

const today = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Algiers',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).format(new Date());

const tomorrowDate = new Date(`${today}T00:00:00.000Z`);
tomorrowDate.setUTCDate(tomorrowDate.getUTCDate() + 1);
const tomorrow = tomorrowDate.toISOString().slice(0, 10);

const requestRecord = {
  id: 'ot-1',
  organizationId: ORG_ID,
  branchId: BRANCH_ID,
  employeeId: 'emp-1',
  date: new Date(`${today}T00:00:00.000Z`),
  minutes: 120,
  reason: 'Month-end stock count',
  status: 'pending' as const,
  requestedByUserId: 'user-employee',
  decidedByUserId: null,
  decisionNote: null,
  decidedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  employee: { fullName: 'Employee One', employeeNumber: 'E-001' },
  branch: { name: 'Main' },
  requestedBy: { fullName: 'Employee One' },
  decidedBy: null,
};

const approvedRecord = {
  ...requestRecord,
  status: 'approved' as const,
  decidedByUserId: 'user-manager',
  decisionNote: 'Approved',
  decidedAt: new Date(),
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

const otherManager: AuthUser = {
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

describe('OvertimeService', () => {
  const employeeFindUnique = jest.fn();
  const organizationFindUnique = jest.fn();
  const overtimeFindFirst = jest.fn();
  const overtimeFindUnique = jest.fn();
  const overtimeFindMany = jest.fn();
  const overtimeCount = jest.fn();
  const overtimeCreate = jest.fn();
  const userFindUnique = jest.fn();
  const txUpdate = jest.fn();
  const txAuditCreate = jest.fn();
  const transaction = jest.fn();
  const auditRecord = jest.fn();
  const notifyRoles = jest.fn();
  const notifyUser = jest.fn();

  const tx = {
    overtimeRequest: { update: txUpdate },
    auditLog: { create: txAuditCreate },
  };

  const prisma = {
    employee: { findUnique: employeeFindUnique },
    organization: { findUnique: organizationFindUnique },
    overtimeRequest: {
      findFirst: overtimeFindFirst,
      findUnique: overtimeFindUnique,
      findMany: overtimeFindMany,
      count: overtimeCount,
      create: overtimeCreate,
    },
    user: { findUnique: userFindUnique },
    $transaction: transaction,
  } as unknown as PrismaService;

  const audit = { record: auditRecord } as unknown as AuditService;
  const notifications = {
    createForRoles: notifyRoles,
    createForUser: notifyUser,
  } as unknown as NotificationsService;

  const service = new OvertimeService(prisma, audit, notifications);

  beforeEach(() => {
    jest.clearAllMocks();
    employeeFindUnique.mockResolvedValue(employeeRecord);
    organizationFindUnique.mockResolvedValue({
      timezone: 'Africa/Algiers',
    });
    overtimeFindFirst.mockResolvedValue(null);
    overtimeCreate.mockResolvedValue(requestRecord);
    auditRecord.mockResolvedValue(undefined);
    notifyRoles.mockResolvedValue(undefined);
    notifyUser.mockResolvedValue(undefined);
    userFindUnique.mockResolvedValue({ id: 'user-employee' });
    transaction.mockImplementation(
      async (callback: (client: unknown) => Promise<unknown>) =>
        callback(tx),
    );
    txUpdate.mockResolvedValue({});
    txAuditCreate.mockResolvedValue({});
  });

  it('rejects an overtime request without an employee link', async () => {
    await expect(
      service.createRequest(
        { date: today, minutes: 60, reason: 'Late delivery' },
        { ...employeeUser, employeeId: undefined },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a future overtime date', async () => {
    await expect(
      service.createRequest(
        { date: tomorrow, minutes: 60, reason: 'Late delivery' },
        employeeUser,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a duplicate overtime date', async () => {
    overtimeFindFirst.mockResolvedValue({ id: 'ot-existing' });

    await expect(
      service.createRequest(
        { date: today, minutes: 60, reason: 'Late delivery' },
        employeeUser,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('creates an overtime request with audit and manager notifications', async () => {
    const result = await service.createRequest(
      { date: today, minutes: 120, reason: 'Month-end stock count' },
      employeeUser,
    );

    expect(result.status).toBe('pending');
    expect(overtimeCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          employeeId: 'emp-1',
          minutes: 120,
        }),
      }),
    );
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'overtime.requested' }),
    );
    expect(notifyRoles).toHaveBeenCalledWith(
      expect.objectContaining({
        roleNames: ['branch_manager', 'hr_manager', 'accountant'],
      }),
    );
  });

  it('returns 404 for an unknown overtime request', async () => {
    overtimeFindUnique.mockResolvedValue(null);

    await expect(
      service.decide('ot-missing', { decision: 'approved' }, branchManager),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('denies a manager from another branch', async () => {
    overtimeFindUnique.mockResolvedValue(requestRecord);

    await expect(
      service.decide('ot-1', { decision: 'approved' }, otherManager),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a decision on a non-pending request', async () => {
    overtimeFindUnique.mockResolvedValue(approvedRecord);

    await expect(
      service.decide('ot-1', { decision: 'rejected' }, branchManager),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('approves overtime transactionally, audits, and notifies the employee', async () => {
    overtimeFindUnique
      .mockResolvedValueOnce(requestRecord)
      .mockResolvedValueOnce(approvedRecord);

    const result = await service.decide(
      'ot-1',
      { decision: 'approved', note: 'Approved' },
      branchManager,
    );

    expect(txUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'approved' }),
      }),
    );
    expect(txAuditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'overtime.approved' }),
      }),
    );
    expect(notifyUser).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'overtime.approved' }),
    );
    expect(result.status).toBe('approved');
  });

  it('scopes the overtime list to the employee own records', async () => {
    overtimeFindMany.mockResolvedValue([]);
    overtimeCount.mockResolvedValue(0);

    await service.listRequests({ page: 1, pageSize: 20 }, employeeUser);

    expect(overtimeFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ employeeId: 'emp-1' }),
      }),
    );
  });

  it('blocks an employee from listing a coworker overtime', async () => {
    await expect(
      service.listRequests(
        { page: 1, pageSize: 20, employeeId: 'emp-2' },
        employeeUser,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('scopes a branch manager overtime list to their branch', async () => {
    overtimeFindMany.mockResolvedValue([]);
    overtimeCount.mockResolvedValue(0);

    await service.listRequests({ page: 1, pageSize: 20 }, branchManager);

    expect(overtimeFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ branchId: BRANCH_ID }),
      }),
    );
  });

  it('scopes an organization role to the organization', async () => {
    overtimeFindMany.mockResolvedValue([]);
    overtimeCount.mockResolvedValue(0);

    await service.listRequests({ page: 1, pageSize: 20 }, hrUser);

    const where = overtimeFindMany.mock.calls[0][0].where;
    expect(where.organizationId).toBe(ORG_ID);
    expect(where.branchId).toBeUndefined();
  });
});
