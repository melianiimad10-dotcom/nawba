import { requestActors } from '../common/request.test-helpers';
import type { ConfigService } from '@nestjs/config';
import type { AuditService } from '../audit/audit.service';
import type { AttendanceService } from '../attendance/attendance.service';
import type { PrismaService } from '../prisma/prisma.service';
import { QrScanListService } from './qr-scan-list.service';
import { QrScanService } from './qr-scan.service';
import { QrTokenService, type QrTokenPayload } from './qr-token.service';
import { QrService } from './qr.service';

export const ORG_ID = 'org-1';
export const BRANCH_ID = 'branch-1';
export const QR_ID = 'qr-1';
export const TOKEN_ID = 'token-1';

export const { employeeUser, branchManager } = requestActors(ORG_ID, BRANCH_ID);

export const employeeRecord = {
  id: 'emp-1',
  organizationId: ORG_ID,
  branchId: BRANCH_ID,
  fullName: 'Employee One',
  employeeNumber: 'E-001',
  status: 'active',
};

export const payload: QrTokenPayload = {
  v: 1,
  jti: TOKEN_ID,
  qrId: QR_ID,
  orgId: ORG_ID,
  branchId: BRANCH_ID,
  exp: Math.floor(Date.now() / 1000) + 300,
};

/** Creates a mock QR token DB record with optional overrides. */
export function tokenRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: TOKEN_ID,
    qrCodeId: QR_ID,
    organizationId: ORG_ID,
    branchId: BRANCH_ID,
    expiresAt: new Date(Date.now() + 300_000),
    usedAt: null,
    usedByEmployeeId: null,
    supersededAt: null,
    qrCode: { id: QR_ID, status: 'active' },
    ...overrides,
  };
}

/** Creates a mock QR scan DB record with optional overrides. */
export function scanRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: 'scan-1',
    organizationId: ORG_ID,
    branchId: BRANCH_ID,
    employeeId: 'emp-1',
    qrCodeId: QR_ID,
    tokenId: TOKEN_ID,
    action: 'check_in',
    result: 'success',
    reason: null,
    eventId: 'event-1',
    clientRequestId: null,
    occurredAt: new Date('2026-11-08T08:00:00.000Z'),
    employee: { fullName: 'Employee One', employeeNumber: 'E-001' },
    branch: { name: 'Main' },
    ...overrides,
  };
}

/** Declares every jest mock used by the QR service specs. */
function createQrMocks() {
  return {
    branchFindMany: jest.fn(),
    branchFindUnique: jest.fn(),
    employeeFindUnique: jest.fn(),
    qrCodeUpsert: jest.fn(),
    qrCodeFindUnique: jest.fn(),
    qrCodeUpdate: jest.fn(),
    qrTokenUpdateMany: jest.fn(),
    qrTokenCreate: jest.fn(),
    qrTokenFindUnique: jest.fn(),
    qrScanFindUnique: jest.fn(),
    qrScanFindFirst: jest.fn(),
    qrScanCreate: jest.fn(),
    qrScanFindMany: jest.fn(),
    qrScanCount: jest.fn(),
    organizationFindFirst: jest.fn(),
    attendanceEventFindMany: jest.fn(),
    txTokenUpdateMany: jest.fn(),
    txEventCreate: jest.fn(),
    txScanCreate: jest.fn(),
    transaction: jest.fn(),
    auditRecord: jest.fn(),
    verify: jest.fn(),
    createToken: jest.fn(),
    recalculateVerifiedEmployee: jest.fn(),
    resolveShiftWindow: jest.fn(),
  };
}

/** Wires the mocks into a Prisma-shaped client and transaction object. */
function createQrPrisma(mocks: ReturnType<typeof createQrMocks>) {
  const tx = {
    $queryRaw: jest.fn(),
    attendanceQrToken: { updateMany: mocks.txTokenUpdateMany },
    attendanceEvent: { create: mocks.txEventCreate, findFirst: jest.fn() },
    attendanceQrScan: { create: mocks.txScanCreate },
  };

  const prisma = {
    branch: {
      findMany: mocks.branchFindMany,
      findUnique: mocks.branchFindUnique,
    },
    employee: { findUnique: mocks.employeeFindUnique },
    attendanceQrCode: {
      upsert: mocks.qrCodeUpsert,
      findUnique: mocks.qrCodeFindUnique,
      update: mocks.qrCodeUpdate,
    },
    attendanceQrToken: {
      updateMany: mocks.qrTokenUpdateMany,
      create: mocks.qrTokenCreate,
      findUnique: mocks.qrTokenFindUnique,
    },
    attendanceQrScan: {
      findUnique: mocks.qrScanFindUnique,
      findFirst: mocks.qrScanFindFirst,
      create: mocks.qrScanCreate,
      findMany: mocks.qrScanFindMany,
      count: mocks.qrScanCount,
    },
    organization: { findFirst: mocks.organizationFindFirst },
    attendanceEvent: { findMany: mocks.attendanceEventFindMany },
    $transaction: mocks.transaction,
  } as unknown as PrismaService;

  return { prisma, tx };
}

/** Resets every mock to the default happy-path values. */
function resetQrMocks(
  mocks: ReturnType<typeof createQrMocks>,
  tx: ReturnType<typeof createQrPrisma>['tx'],
) {
  jest.clearAllMocks();
  mocks.branchFindMany.mockResolvedValue([]);
  mocks.employeeFindUnique.mockResolvedValue(employeeRecord);
  mocks.verify.mockReturnValue(payload);
  mocks.qrTokenFindUnique.mockResolvedValue(tokenRecord());
  mocks.qrScanFindUnique.mockResolvedValue(null);
  mocks.qrScanFindFirst.mockResolvedValue(null);
  mocks.qrScanCreate.mockImplementation(
    async ({ data }: { data: Record<string, unknown> }) =>
      scanRecord({
        result: data.result,
        action: data.action,
        reason: data.reason,
      }),
  );
  mocks.qrScanFindMany.mockResolvedValue([]);
  mocks.qrScanCount.mockResolvedValue(0);
  mocks.organizationFindFirst.mockResolvedValue({ timezone: 'Africa/Algiers' });
  mocks.attendanceEventFindMany.mockResolvedValue([]);
  mocks.resolveShiftWindow.mockResolvedValue({
    date: '2026-11-08',
    start: new Date('2026-11-08T06:00:00.000Z'),
    end: new Date('2026-11-08T21:00:00.000Z'),
  });
  mocks.transaction.mockImplementation(
    async (callback: (client: unknown) => Promise<unknown>) => callback(tx),
  );
  mocks.txTokenUpdateMany.mockResolvedValue({ count: 1 });
  mocks.txEventCreate.mockResolvedValue({ id: 'event-1' });
  mocks.txScanCreate.mockResolvedValue(scanRecord());
  mocks.auditRecord.mockResolvedValue(undefined);
  mocks.recalculateVerifiedEmployee.mockResolvedValue(undefined);
}

/** Builds mocked services and Prisma client for QR service unit tests. */
export function createQrHarness() {
  const mocks = createQrMocks();
  const { prisma, tx } = createQrPrisma(mocks);

  const audit = { record: mocks.auditRecord } as unknown as AuditService;
  const tokens = {
    verify: mocks.verify,
    createToken: mocks.createToken,
    ttlSeconds: 300,
  } as unknown as QrTokenService;
  const attendance = {
    recalculateVerifiedEmployee: mocks.recalculateVerifiedEmployee,
    resolveShiftWindow: mocks.resolveShiftWindow,
  } as unknown as AttendanceService;
  const config = {
    get: jest.fn().mockReturnValue('http://localhost:3002'),
  } as unknown as ConfigService;

  return {
    service: new QrService(prisma, audit, tokens, config),
    scanService: new QrScanService(prisma, tokens, attendance),
    listService: new QrScanListService(prisma),
    mocks: {
      branchFindMany: mocks.branchFindMany,
      branchFindUnique: mocks.branchFindUnique,
      employeeFindUnique: mocks.employeeFindUnique,
      qrTokenFindUnique: mocks.qrTokenFindUnique,
      qrScanFindFirst: mocks.qrScanFindFirst,
      qrScanCreate: mocks.qrScanCreate,
      qrScanFindMany: mocks.qrScanFindMany,
      attendanceEventFindMany: mocks.attendanceEventFindMany,
      txTokenUpdateMany: mocks.txTokenUpdateMany,
      txEventCreate: mocks.txEventCreate,
      verify: mocks.verify,
      recalculateVerifiedEmployee: mocks.recalculateVerifiedEmployee,
      resolveShiftWindow: mocks.resolveShiftWindow,
    },
    reset: () => resetQrMocks(mocks, tx),
  };
}
