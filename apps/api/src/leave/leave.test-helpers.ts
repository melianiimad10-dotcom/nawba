import { requestActors } from '../common/request.test-helpers';
import type { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/auth/auth-user';
import type { NotificationsService } from '../notifications/notifications.service';
import type { PrismaService } from '../prisma/prisma.service';
import { LeaveDecisionsService } from './leave-decisions.service';
import { LeaveService } from './leave.service';

export const ORG_ID = 'org-1';
export const BRANCH_ID = 'branch-1';

export const leaveType = {
  id: 'type-1',
  organizationId: ORG_ID,
  name: 'Annual leave',
  accrualDays: 30,
};

export const requestRecord = {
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

export const approvedRecord = {
  ...requestRecord,
  status: 'approved' as const,
  decidedByUserId: 'user-manager',
  decisionNote: 'Approved',
  decidedAt: new Date('2026-11-02T09:00:00.000Z'),
  decidedBy: { fullName: 'Manager One' },
};

export const { employeeUser, branchManager, employeeRecord } = requestActors(ORG_ID, BRANCH_ID);

export const hrUser: AuthUser = {
  userId: 'user-hr',
  organizationId: ORG_ID,
  roles: ['hr_manager'],
};

export const createInput = {
  leaveTypeId: 'type-1',
  startDate: '2026-11-10',
  endDate: '2026-11-12',
  reason: 'Family trip',
};

/** Declares every jest mock used by the leave service specs. */
function createLeaveMocks() {
  return {
    leaveTypeFindUnique: jest.fn(),
    leaveRequestFindFirst: jest.fn(),
    leaveRequestFindUnique: jest.fn(),
    leaveRequestFindMany: jest.fn(),
    leaveRequestCount: jest.fn(),
    leaveRequestCreate: jest.fn(),
    balanceFindUnique: jest.fn(),
    balanceFindMany: jest.fn(),
    balanceCreate: jest.fn(),
    employeeFindUnique: jest.fn(),
    txRequestUpdate: jest.fn(),
    txBalanceUpdate: jest.fn(),
    txAuditCreate: jest.fn(),
    transaction: jest.fn(),
    auditRecord: jest.fn(),
    notifyRoles: jest.fn(),
    notifyUser: jest.fn(),
    userFindUnique: jest.fn(),
  };
}

/** Wires the mocks into a Prisma-shaped client and transaction object. */
function createLeavePrisma(mocks: ReturnType<typeof createLeaveMocks>) {
  const tx = {
    leaveRequest: { updateMany: mocks.txRequestUpdate },
    leaveBalance: { updateMany: mocks.txBalanceUpdate },
    auditLog: { create: mocks.txAuditCreate },
  };

  const prisma = {
    leaveType: { findUnique: mocks.leaveTypeFindUnique },
    leaveRequest: {
      findFirst: mocks.leaveRequestFindFirst,
      findUnique: mocks.leaveRequestFindUnique,
      findMany: mocks.leaveRequestFindMany,
      count: mocks.leaveRequestCount,
      create: mocks.leaveRequestCreate,
    },
    leaveBalance: {
      findUnique: mocks.balanceFindUnique,
      findMany: mocks.balanceFindMany,
      create: mocks.balanceCreate,
    },
    employee: { findUnique: mocks.employeeFindUnique },
    user: { findUnique: mocks.userFindUnique },
    $transaction: mocks.transaction,
  } as unknown as PrismaService;

  return { prisma, tx };
}

/** Resets every mock to the default happy-path values. */
function resetLeaveMocks(
  mocks: ReturnType<typeof createLeaveMocks>,
  tx: ReturnType<typeof createLeavePrisma>['tx'],
) {
  jest.clearAllMocks();
  mocks.employeeFindUnique.mockResolvedValue(employeeRecord);
  mocks.leaveTypeFindUnique.mockResolvedValue(leaveType);
  mocks.leaveRequestFindFirst.mockResolvedValue(null);
  mocks.balanceFindUnique.mockResolvedValue({
    id: 'bal-1',
    entitledDays: 30,
    usedDays: 0,
  });
  mocks.leaveRequestCreate.mockResolvedValue(requestRecord);
  mocks.balanceCreate.mockResolvedValue({});
  mocks.auditRecord.mockResolvedValue(undefined);
  mocks.notifyRoles.mockResolvedValue(undefined);
  mocks.notifyUser.mockResolvedValue(undefined);
  mocks.userFindUnique.mockResolvedValue({ id: 'user-employee' });
  mocks.transaction.mockImplementation(
    async (callback: (client: unknown) => Promise<unknown>) => callback(tx),
  );
  mocks.txRequestUpdate.mockResolvedValue({ count: 1 });
  mocks.txBalanceUpdate.mockResolvedValue({ count: 1 });
  mocks.txAuditCreate.mockResolvedValue({});
}

/** Builds mocked Prisma/Audit/Notifications dependencies for leave unit specs. */
export function createLeaveHarness() {
  const mocks = createLeaveMocks();
  const { prisma, tx } = createLeavePrisma(mocks);

  const audit = { record: mocks.auditRecord } as unknown as AuditService;
  const notifications = {
    createForRoles: mocks.notifyRoles,
    createForUser: mocks.notifyUser,
  } as unknown as NotificationsService;

  return {
    service: new LeaveService(prisma, audit, notifications),
    decisionsService: new LeaveDecisionsService(prisma, notifications),
    mocks: {
      leaveTypeFindUnique: mocks.leaveTypeFindUnique,
      leaveRequestFindFirst: mocks.leaveRequestFindFirst,
      leaveRequestFindUnique: mocks.leaveRequestFindUnique,
      leaveRequestFindMany: mocks.leaveRequestFindMany,
      leaveRequestCount: mocks.leaveRequestCount,
      balanceFindUnique: mocks.balanceFindUnique,
      balanceFindMany: mocks.balanceFindMany,
      balanceCreate: mocks.balanceCreate,
      employeeFindUnique: mocks.employeeFindUnique,
      txRequestUpdate: mocks.txRequestUpdate,
      txBalanceUpdate: mocks.txBalanceUpdate,
      txAuditCreate: mocks.txAuditCreate,
      transaction: mocks.transaction,
      auditRecord: mocks.auditRecord,
      notifyRoles: mocks.notifyRoles,
      notifyUser: mocks.notifyUser,
    },
    reset: () => resetLeaveMocks(mocks, tx),
  };
}
