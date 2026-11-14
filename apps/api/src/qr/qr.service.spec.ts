import { ForbiddenException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { AuditService } from '../audit/audit.service';
import type { AttendanceService } from '../attendance/attendance.service';
import type { AuthUser } from '../common/auth/auth-user';
import type { PrismaService } from '../prisma/prisma.service';
import {
  InvalidQrTokenError,
  QrTokenService,
  type QrTokenPayload,
} from './qr-token.service';
import { QrService } from './qr.service';

const ORG_ID = 'org-1';
const BRANCH_ID = 'branch-1';
const QR_ID = 'qr-1';
const TOKEN_ID = 'token-1';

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

const employeeRecord = {
  id: 'emp-1',
  organizationId: ORG_ID,
  branchId: BRANCH_ID,
  fullName: 'Employee One',
  employeeNumber: 'E-001',
  status: 'active',
};

const payload: QrTokenPayload = {
  v: 1,
  jti: TOKEN_ID,
  qrId: QR_ID,
  orgId: ORG_ID,
  branchId: BRANCH_ID,
  exp: Math.floor(Date.now() / 1000) + 300,
};

function tokenRecord(overrides: Record<string, unknown> = {}) {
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

function scanRecord(overrides: Record<string, unknown> = {}) {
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

describe('QrService', () => {
  const branchFindMany = jest.fn();
  const branchFindUnique = jest.fn();
  const employeeFindUnique = jest.fn();
  const qrCodeUpsert = jest.fn();
  const qrCodeFindUnique = jest.fn();
  const qrCodeUpdate = jest.fn();
  const qrTokenUpdateMany = jest.fn();
  const qrTokenCreate = jest.fn();
  const qrTokenFindUnique = jest.fn();
  const qrScanFindUnique = jest.fn();
  const qrScanFindFirst = jest.fn();
  const qrScanCreate = jest.fn();
  const qrScanFindMany = jest.fn();
  const qrScanCount = jest.fn();
  const organizationFindFirst = jest.fn();
  const attendanceEventFindMany = jest.fn();
  const txTokenUpdateMany = jest.fn();
  const txEventCreate = jest.fn();
  const txScanCreate = jest.fn();
  const transaction = jest.fn();
  const auditRecord = jest.fn();
  const verify = jest.fn();
  const createToken = jest.fn();
  const recalculateVerifiedEmployee = jest.fn();
  const resolveShiftWindow = jest.fn();

  const tx = {
    attendanceQrToken: { updateMany: txTokenUpdateMany },
    attendanceEvent: { create: txEventCreate },
    attendanceQrScan: { create: txScanCreate },
  };

  const prisma = {
    branch: {
      findMany: branchFindMany,
      findUnique: branchFindUnique,
    },
    employee: { findUnique: employeeFindUnique },
    attendanceQrCode: {
      upsert: qrCodeUpsert,
      findUnique: qrCodeFindUnique,
      update: qrCodeUpdate,
    },
    attendanceQrToken: {
      updateMany: qrTokenUpdateMany,
      create: qrTokenCreate,
      findUnique: qrTokenFindUnique,
    },
    attendanceQrScan: {
      findUnique: qrScanFindUnique,
      findFirst: qrScanFindFirst,
      create: qrScanCreate,
      findMany: qrScanFindMany,
      count: qrScanCount,
    },
    organization: { findFirst: organizationFindFirst },
    attendanceEvent: { findMany: attendanceEventFindMany },
    $transaction: transaction,
  } as unknown as PrismaService;

  const audit = { record: auditRecord } as unknown as AuditService;
  const tokens = {
    verify,
    createToken,
    ttlSeconds: 300,
  } as unknown as QrTokenService;
  const attendance = {
    recalculateVerifiedEmployee,
    resolveShiftWindow,
  } as unknown as AttendanceService;
  const config = {
    get: jest.fn().mockReturnValue('http://localhost:3002'),
  } as unknown as ConfigService;

  const service = new QrService(
    prisma,
    audit,
    tokens,
    attendance,
    config,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    branchFindMany.mockResolvedValue([]);
    employeeFindUnique.mockResolvedValue(employeeRecord);
    verify.mockReturnValue(payload);
    qrTokenFindUnique.mockResolvedValue(tokenRecord());
    qrScanFindUnique.mockResolvedValue(null);
    qrScanFindFirst.mockResolvedValue(null);
    qrScanCreate.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) =>
        scanRecord({
          result: data.result,
          action: data.action,
          reason: data.reason,
        }),
    );
    qrScanFindMany.mockResolvedValue([]);
    qrScanCount.mockResolvedValue(0);
    organizationFindFirst.mockResolvedValue({
      timezone: 'Africa/Algiers',
    });
    attendanceEventFindMany.mockResolvedValue([]);
    resolveShiftWindow.mockResolvedValue({
      date: '2026-11-08',
      start: new Date('2026-11-08T06:00:00.000Z'),
      end: new Date('2026-11-08T21:00:00.000Z'),
    });
    transaction.mockImplementation(
      async (callback: (client: unknown) => Promise<unknown>) =>
        callback(tx),
    );
    txTokenUpdateMany.mockResolvedValue({ count: 1 });
    txEventCreate.mockResolvedValue({ id: 'event-1' });
    txScanCreate.mockResolvedValue(scanRecord());
    auditRecord.mockResolvedValue(undefined);
    recalculateVerifiedEmployee.mockResolvedValue(undefined);
  });

  it('denies QR administration to employee accounts', async () => {
    await expect(service.listCodes(employeeUser)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(branchFindMany).not.toHaveBeenCalled();
  });

  it('denies QR administration to a branch manager without a branch', async () => {
    await expect(
      service.listCodes({
        userId: 'user-manager',
        organizationId: ORG_ID,
        roles: ['branch_manager'],
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('denies refreshing a QR code for another branch', async () => {
    branchFindUnique.mockResolvedValue({
      id: 'branch-2',
      organizationId: ORG_ID,
    });

    await expect(
      service.refresh('branch-2', branchManager),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('denies scanning without an employee link', async () => {
    await expect(
      service.scan(
        { token: 'signed-token' },
        { ...employeeUser, employeeId: undefined },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('records an invalid token rejection', async () => {
    verify.mockImplementation(() => {
      throw new InvalidQrTokenError('bad signature');
    });

    const result = await service.scan({ token: 'signed-token' }, employeeUser);

    expect(result.result).toBe('invalid_token');
    expect(qrScanCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          employeeId: 'emp-1',
          result: 'invalid_token',
        }),
      }),
    );
  });

  it('records an expired QR token', async () => {
    qrTokenFindUnique.mockResolvedValue(
      tokenRecord({ expiresAt: new Date(Date.now() - 1000) }),
    );

    const result = await service.scan({ token: 'signed-token' }, employeeUser);

    expect(result.result).toBe('expired');
  });

  it('records a disabled QR code', async () => {
    qrTokenFindUnique.mockResolvedValue(
      tokenRecord({ qrCode: { id: QR_ID, status: 'disabled' } }),
    );

    const result = await service.scan({ token: 'signed-token' }, employeeUser);

    expect(result.result).toBe('disabled');
  });

  it('records a wrong-branch scan', async () => {
    employeeFindUnique.mockResolvedValue({
      ...employeeRecord,
      branchId: 'branch-2',
    });

    const result = await service.scan({ token: 'signed-token' }, employeeUser);

    expect(result.result).toBe('wrong_branch');
  });

  it('records a replayed token used by another employee', async () => {
    qrTokenFindUnique.mockResolvedValue(
      tokenRecord({
        usedAt: new Date(),
        usedByEmployeeId: 'emp-2',
      }),
    );

    const result = await service.scan({ token: 'signed-token' }, employeeUser);

    expect(result.result).toBe('replayed');
  });

  it('records a duplicate scan within the debounce window', async () => {
    qrScanFindFirst.mockResolvedValue({ id: 'recent-scan' });

    const result = await service.scan({ token: 'signed-token' }, employeeUser);

    expect(result.result).toBe('duplicate');
  });

  it('rejects an off-shift scan instead of deriving a check-out', async () => {
    resolveShiftWindow.mockResolvedValue(null);
    attendanceEventFindMany.mockResolvedValue([
      { type: 'check_in' },
    ]);

    const result = await service.scan({ token: 'signed-token' }, employeeUser);

    expect(result.result).toBe('off_shift');
    expect(txEventCreate).not.toHaveBeenCalled();
    expect(qrScanCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          result: 'off_shift',
          action: null,
        }),
      }),
    );
  });

  it('uses the resolved shift window for next-action state', async () => {
    const start = new Date('2026-11-09T06:00:00.000Z');
    const end = new Date('2026-11-09T21:00:00.000Z');
    resolveShiftWindow.mockResolvedValue({
      date: '2026-11-09',
      start,
      end,
    });
    attendanceEventFindMany.mockResolvedValue([{ type: 'check_in' }]);

    const result = await service.scan({ token: 'signed-token' }, employeeUser);

    expect(attendanceEventFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          employeeId: 'emp-1',
          occurredAt: { gte: start, lte: end },
        },
      }),
    );
    expect(txEventCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: 'check_out' }),
      }),
    );
    expect(result.result).toBe('success');
  });

  it('records an invalid sequence when checked in with an open break', async () => {
    attendanceEventFindMany.mockResolvedValue([
      { type: 'check_in' },
      { type: 'break_start' },
    ]);

    const result = await service.scan({ token: 'signed-token' }, employeeUser);

    expect(result.result).toBe('invalid_sequence');
  });

  it('creates a check-in event for a valid scan', async () => {
    const result = await service.scan({ token: 'signed-token' }, employeeUser);

    expect(txTokenUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: TOKEN_ID, usedAt: null }),
      }),
    );
    expect(txEventCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          employeeId: 'emp-1',
          type: 'check_in',
          source: 'qr',
        }),
      }),
    );
    expect(recalculateVerifiedEmployee).toHaveBeenCalledWith(
      'emp-1',
      '2026-11-08',
    );
    expect(result).toMatchObject({
      result: 'success',
      action: 'check_in',
      eventId: 'event-1',
      reconciled: false,
    });
  });

  it('denies scan history to employee accounts', async () => {
    await expect(
      service.listScans({ page: 1, pageSize: 20 }, employeeUser),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('scopes scan history for a branch manager', async () => {
    await service.listScans({ page: 1, pageSize: 20 }, branchManager);

    expect(qrScanFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ branchId: BRANCH_ID }),
      }),
    );
  });
});
