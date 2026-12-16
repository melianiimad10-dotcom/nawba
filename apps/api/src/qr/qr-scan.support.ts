import { ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  QrScanAction,
  QrScanResponse,
  QrScanResult,
} from '@nawba/shared';
import type { AuthUser } from '../common/auth/auth-user';
import type { PrismaService } from '../prisma/prisma.service';
import {
  EMPLOYEE_SELECT,
  SCAN_INCLUDE,
  toQrScanResponse,
  type QrEmployeeRecord,
} from './qr.records';

export async function requireQrEmployee(
  prisma: PrismaService,
  user: AuthUser,
): Promise<QrEmployeeRecord> {
  if (!user.employeeId) {
    throw new ForbiddenException(
      'Employee account is not linked to an employee record',
    );
  }

  const employee = await prisma.employee.findUnique({
    where: { id: user.employeeId },
    select: EMPLOYEE_SELECT,
  });

  if (
    !employee ||
    employee.organizationId !== user.organizationId
  ) {
    throw new ForbiddenException('Employee access denied');
  }

  return employee;
}

export async function resolveQrNextAction(
  prisma: Pick<Prisma.TransactionClient, 'attendanceEvent'>,
  employeeId: string,
  window: { date: string; start: Date; end: Date },
): Promise<{
  action: QrScanAction | null;
  date: string;
  reason: string | null;
}> {
  const events = await prisma.attendanceEvent.findMany({
    where: {
      employeeId,
      occurredAt: { gte: window.start, lte: window.end },
    },
    orderBy: { occurredAt: 'asc' },
    select: { type: true },
  });

  let checkedIn = false;
  let onBreak = false;
  let onExit = false;

  for (const event of events) {
    switch (event.type) {
      case 'check_in':
        checkedIn = true;
        break;
      case 'check_out':
        checkedIn = false;
        onBreak = false;
        onExit = false;
        break;
      case 'break_start':
        onBreak = true;
        break;
      case 'break_end':
        onBreak = false;
        break;
      case 'temporary_exit':
        onExit = true;
        break;
      case 'return':
        onExit = false;
        break;
    }
  }

  if (!checkedIn) {
    return { action: 'check_in', date: window.date, reason: null };
  }

  if (onBreak) {
    return {
      action: null,
      date: window.date,
      reason: 'End the open break before checking out',
    };
  }

  if (onExit) {
    return {
      action: null,
      date: window.date,
      reason:
        'Return from the temporary exit before checking out',
    };
  }

  return {
    action: 'check_out',
    date: window.date,
    reason: null,
  };
}

export async function rejectQrScan(
  prisma: PrismaService,
  input: {
    employee: QrEmployeeRecord;
    now: Date;
    token?: {
      id: string;
      qrCodeId: string;
      branchId: string;
    } | null;
    result: QrScanResult;
    reason: string;
    clientRequestId?: string;
  },
): Promise<QrScanResponse> {
  try {
    const scan = await prisma.attendanceQrScan.create({
      data: {
        organizationId: input.employee.organizationId,
        branchId: input.token?.branchId ?? input.employee.branchId,
        employeeId: input.employee.id,
        qrCodeId: input.token?.qrCodeId ?? null,
        tokenId: input.token?.id ?? null,
        action: null,
        result: input.result,
        reason: input.reason.slice(0, 300),
        clientRequestId: input.clientRequestId ?? null,
        occurredAt: input.now,
      },
      include: SCAN_INCLUDE,
    });

    return toQrScanResponse(scan, false);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002' &&
      input.clientRequestId
    ) {
      const existing = await prisma.attendanceQrScan.findUnique({
        where: {
          employeeId_clientRequestId: {
            employeeId: input.employee.id,
            clientRequestId: input.clientRequestId,
          },
        },
        include: SCAN_INCLUDE,
      });

      if (existing) {
        return toQrScanResponse(existing, true);
      }
    }

    throw error;
  }
}
