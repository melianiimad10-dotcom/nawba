import { requestActors } from '../common/request.test-helpers';
import type { AuditService } from '../audit/audit.service';
import type { AttendanceService } from '../attendance/attendance.service';
import type { AuthUser } from '../common/auth/auth-user';
import type { NotificationsService } from '../notifications/notifications.service';
import type { PrismaService } from '../prisma/prisma.service';
import { CorrectionsService } from './corrections.service';

export const ORG_ID = 'org-1';
export const BRANCH_ID = 'branch-1';

export const adjustmentRecord = {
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

export const approvedRecord = {
  ...adjustmentRecord,
  status: 'approved' as const,
  decidedByUserId: 'user-manager',
  decisionNote: 'Approved',
  decidedAt: new Date('2026-11-08T10:00:00.000Z'),
  decidedBy: { fullName: 'Manager One' },
};

export const rejectedRecord = {
  ...adjustmentRecord,
  status: 'rejected' as const,
  decidedByUserId: 'user-manager',
  decisionNote: 'Not accepted',
  decidedAt: new Date('2026-11-08T10:00:00.000Z'),
  decidedBy: { fullName: 'Manager One' },
};

export const { employeeUser, branchManager, employeeRecord } = requestActors(ORG_ID, BRANCH_ID);

export const otherBranchManager: AuthUser = {
  userId: 'user-manager-2',
  organizationId: ORG_ID,
  branchId: 'branch-2',
  roles: ['branch_manager'],
};

export const hrUser: AuthUser = {
  userId: 'user-hr',
  organizationId: ORG_ID,
  roles: ['hr_manager'],
};

/** Builds mocked dependencies for corrections unit specs. */
export function createCorrectionsHarness() {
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
    attendanceAdjustment: { updateMany: txAdjustmentUpdate },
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

  const reset = () => {
    jest.clearAllMocks();
    employeeFindUnique.mockResolvedValue(employeeRecord);
    adjustmentCreate.mockResolvedValue(adjustmentRecord);
    auditRecord.mockResolvedValue(undefined);
    notifyRoles.mockResolvedValue(undefined);
    notifyUser.mockResolvedValue(undefined);
    recalculate.mockResolvedValue(undefined);
    userFindUnique.mockResolvedValue({ id: 'user-employee' });
    transaction.mockImplementation(
      async (callback: (client: unknown) => Promise<unknown>) => callback(tx),
    );
    txAdjustmentUpdate.mockResolvedValue({ count: 1 });
    txEventCreate.mockResolvedValue({ id: 'event-1' });
    txAuditCreate.mockResolvedValue({});
  };

  return {
    service: new CorrectionsService(prisma, audit, notifications, attendance),
    mocks: {
      adjustmentFindUnique,
      adjustmentFindMany,
      adjustmentCount,
      adjustmentCreate,
      employeeFindUnique,
      txAdjustmentUpdate,
      txEventCreate,
      txAuditCreate,
      transaction,
      auditRecord,
      notifyRoles,
      notifyUser,
      recalculate,
    },
    reset,
  };
}
