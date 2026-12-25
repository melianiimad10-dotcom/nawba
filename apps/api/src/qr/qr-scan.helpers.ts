import { Prisma, type AttendanceEventType } from '@prisma/client';
import type { QrScanAction, QrScanResponse } from '@nawba/shared';
import { punchDevice } from '../alerts/device-mark';
import type { AttendanceService } from '../attendance/attendance.service';
import type { PrismaService } from '../prisma/prisma.service';
import {
  DUPLICATE_WINDOW_MS,
  QrConflictError,
  SCAN_INCLUDE,
  toQrScanResponse,
  type QrEmployeeRecord,
} from './qr.records';
import { rejectQrScan, resolveQrNextAction } from './qr-scan.support';
import {
  InvalidQrTokenError,
  type QrTokenPayload,
  type QrTokenService,
} from './qr-token.service';

/** Looks up an idempotent QR scan receipt by clientRequestId, if present. */
export async function findClientScanReceipt(
  prisma: PrismaService,
  employeeId: string,
  clientRequestId?: string,
): Promise<QrScanResponse | null> {
  if (!clientRequestId) return null;
  const existing = await prisma.attendanceQrScan.findUnique({
    where: {
      employeeId_clientRequestId: { employeeId, clientRequestId },
    },
    include: SCAN_INCLUDE,
  });
  return existing ? toQrScanResponse(existing, true) : null;
}

/** Verifies the signed QR token and resolves its active database token record. */
export async function resolveValidQrToken(
  prisma: PrismaService,
  tokens: QrTokenService,
  employee: QrEmployeeRecord,
  rawToken: string,
  now: Date,
  clientRequestId?: string,
) {
  let payload: QrTokenPayload;
  try {
    payload = tokens.verify(rawToken);
  } catch (error) {
    return {
      rejected: await rejectQrScan(prisma, {
        employee,
        now,
        result: 'invalid_token',
        reason:
          error instanceof InvalidQrTokenError
            ? error.message
            : 'Invalid QR token',
        clientRequestId,
      }),
    };
  }

  if (payload.orgId !== employee.organizationId) {
    return {
      rejected: await rejectQrScan(prisma, {
        employee,
        now,
        result: 'invalid_token',
        reason: 'QR token belongs to another organization',
        clientRequestId,
      }),
    };
  }

  const token = await prisma.attendanceQrToken.findUnique({
    where: { id: payload.jti },
    include: { qrCode: true },
  });
  if (
    !token ||
    token.qrCodeId !== payload.qrId ||
    token.organizationId !== payload.orgId ||
    token.branchId !== payload.branchId
  ) {
    return {
      rejected: await rejectQrScan(prisma, {
        employee,
        now,
        result: 'invalid_token',
        reason: 'QR token is not recognized',
        clientRequestId,
      }),
    };
  }
  return { token };
}

type LoadedQrToken = NonNullable<
  Awaited<ReturnType<typeof resolveValidQrToken>>['token']
>;

/** Validates token freshness, branch alignment, and employee status before claiming. */
export async function validateTokenState(
  prisma: PrismaService,
  employee: QrEmployeeRecord,
  token: LoadedQrToken,
  now: Date,
  clientRequestId?: string,
): Promise<QrScanResponse | null> {
  if (token.usedAt) {
    if (token.usedByEmployeeId === employee.id) {
      const prior = await prisma.attendanceQrScan.findFirst({
        where: { tokenId: token.id, employeeId: employee.id, result: 'success' },
        include: SCAN_INCLUDE,
        orderBy: { occurredAt: 'desc' },
      });
      if (prior) return toQrScanResponse(prior, true);
    }
    return rejectQrScan(prisma, {
      employee,
      now,
      token,
      result: 'replayed',
      reason: 'QR code has already been used',
      clientRequestId,
    });
  }

  const checks: Array<{
    fail: boolean;
    result: Parameters<typeof rejectQrScan>[1]['result'];
    reason: string;
  }> = [
    {
      fail: Boolean(token.supersededAt),
      result: 'replayed',
      reason: 'QR code was replaced by a newer code',
    },
    {
      fail: token.expiresAt.getTime() <= now.getTime(),
      result: 'expired',
      reason: 'QR code has expired',
    },
    {
      fail: token.qrCode.status === 'disabled',
      result: 'disabled',
      reason: 'QR code is disabled',
    },
    {
      fail: employee.status !== 'active',
      result: 'employee_inactive',
      reason: 'Employee account is not active',
    },
    {
      fail: employee.branchId !== token.branchId,
      result: 'wrong_branch',
      reason: 'QR code belongs to another branch',
    },
  ];

  const failed = checks.find((check) => check.fail);
  if (failed) {
    return rejectQrScan(prisma, {
      employee,
      now,
      token,
      result: failed.result,
      reason: failed.reason,
      clientRequestId,
    });
  }
  return null;
}

/** Verifies duplicate-scan guard, shift window, and next attendance action. */
export async function resolveEligibleScanAction(
  prisma: PrismaService,
  attendance: AttendanceService,
  employee: QrEmployeeRecord,
  token: LoadedQrToken,
  now: Date,
  clientRequestId?: string,
) {
  const recent = await prisma.attendanceQrScan.findFirst({
    where: {
      employeeId: employee.id,
      result: 'success',
      occurredAt: { gte: new Date(now.getTime() - DUPLICATE_WINDOW_MS) },
    },
  });
  if (recent) {
    return {
      rejected: await rejectQrScan(prisma, {
        employee,
        now,
        token,
        result: 'duplicate',
        reason: 'A scan was recorded moments ago',
        clientRequestId,
      }),
    };
  }

  const shift = await attendance.resolveShiftWindow(employee.id, now);
  if (!shift) {
    return {
      rejected: await rejectQrScan(prisma, {
        employee,
        now,
        token,
        result: 'off_shift',
        reason: 'No assigned shift window covers this time',
        clientRequestId,
      }),
    };
  }

  const next = await resolveQrNextAction(prisma, employee.id, shift);
  if (!next.action) {
    return {
      rejected: await rejectQrScan(prisma, {
        employee,
        now,
        token,
        result: 'invalid_sequence',
        reason: next.reason ?? 'Invalid attendance sequence',
        clientRequestId,
      }),
    };
  }
  return { action: next.action, date: next.date };
}

/** Atomically claims a single-use QR token and writes the attendance event and scan log. */
export async function claimTokenAndRecordScan(
  prisma: PrismaService,
  input: {
    employee: QrEmployeeRecord;
    token: LoadedQrToken;
    action: QrScanAction;
    userId: string;
    now: Date;
    clientRequestId?: string;
  },
) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM employees WHERE id = ${input.employee.id}::uuid FOR UPDATE`;
    const recent = await tx.attendanceEvent.findFirst({
      where: { employeeId: input.employee.id, source: 'rfid',
        occurredAt: { gte: new Date(input.now.getTime() - DUPLICATE_WINDOW_MS) } },
    });
    if (recent) throw new QrConflictError();
    const claimed = await tx.attendanceQrToken.updateMany({
      where: {
        id: input.token.id,
        usedAt: null,
        supersededAt: null,
        expiresAt: { gt: input.now },
      },
      data: { usedAt: input.now, usedByEmployeeId: input.employee.id },
    });
    if (claimed.count !== 1) throw new QrConflictError();

    const event = await tx.attendanceEvent.create({
      data: {
        organizationId: input.employee.organizationId,
        branchId: input.token.branchId,
        employeeId: input.employee.id,
        type: input.action as AttendanceEventType,
        source: 'qr',
        occurredAt: input.now,
        deviceId: 'branch-qr',
        reason: 'Verified branch QR scan',
        createdByUserId: input.userId,
        ...punchDevice({
          organizationId: input.employee.organizationId,
          employeeId: input.employee.id,
        }),
      },
    });
    const scan = await tx.attendanceQrScan.create({
      data: {
        organizationId: input.employee.organizationId,
        branchId: input.token.branchId,
        employeeId: input.employee.id,
        qrCodeId: input.token.qrCodeId,
        tokenId: input.token.id,
        action: input.action,
        result: 'success',
        eventId: event.id,
        clientRequestId: input.clientRequestId ?? null,
        occurredAt: input.now,
      },
      include: SCAN_INCLUDE,
    });
    return { scan, event };
  });
}
