import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { QrScanInput, QrScanResponse } from '@nawba/shared';
import { AttendanceService } from '../attendance/attendance.service';
import type { AuthUser } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { QrConflictError, toQrScanResponse } from './qr.records';
import {
  claimTokenAndRecordScan,
  findClientScanReceipt,
  resolveEligibleScanAction,
  resolveValidQrToken,
  validateTokenState,
} from './qr-scan.helpers';
import { rejectQrScan, requireQrEmployee } from './qr-scan.support';
import { QrTokenService } from './qr-token.service';

/** Validates and records employee branch QR attendance scans idempotently. */
@Injectable()
export class QrScanService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: QrTokenService,
    private readonly attendance: AttendanceService,
  ) {}

  /** Verifies a scanned QR token, records the attendance event, and updates the session. */
  async scan(input: QrScanInput, user: AuthUser): Promise<QrScanResponse> {
    const employee = await requireQrEmployee(this.prisma, user);
    const now = new Date();
    const receipt = await findClientScanReceipt(
      this.prisma,
      employee.id,
      input.clientRequestId,
    );
    if (receipt) return receipt;

    const tokenCheck = await resolveValidQrToken(
      this.prisma,
      this.tokens,
      employee,
      input.token,
      now,
      input.clientRequestId,
    );
    if (tokenCheck.rejected || !tokenCheck.token) {
      return tokenCheck.rejected as QrScanResponse;
    }

    const stateError = await validateTokenState(
      this.prisma,
      employee,
      tokenCheck.token,
      now,
      input.clientRequestId,
    );
    if (stateError) return stateError;

    const eligibility = await resolveEligibleScanAction(
      this.prisma,
      this.attendance,
      employee,
      tokenCheck.token,
      now,
      input.clientRequestId,
    );
    if (eligibility.rejected || !eligibility.action) {
      return eligibility.rejected as QrScanResponse;
    }

    return this.executeClaim(
      employee,
      tokenCheck.token,
      eligibility.action,
      eligibility.date,
      user.userId,
      now,
      input.clientRequestId,
    );
  }

  private async executeClaim(
    employee: Awaited<ReturnType<typeof requireQrEmployee>>,
    token: NonNullable<
      Awaited<ReturnType<typeof resolveValidQrToken>>['token']
    >,
    action: NonNullable<
      Awaited<ReturnType<typeof resolveEligibleScanAction>>['action']
    >,
    date: string,
    userId: string,
    now: Date,
    clientRequestId?: string,
  ): Promise<QrScanResponse> {
    try {
      const created = await claimTokenAndRecordScan(this.prisma, {
        employee,
        token,
        action,
        userId,
        now,
        clientRequestId,
      });
      try {
        await this.attendance.recalculateVerifiedEmployee(employee.id, date);
      } catch {
        // Keep the recorded attendance event authoritative even if recalculation fails.
      }
      return toQrScanResponse(created.scan, false);
    } catch (error) {
      if (error instanceof QrConflictError) {
        return rejectQrScan(this.prisma, {
          employee,
          now,
          token,
          result: 'replayed',
          reason: 'QR code was already used',
          clientRequestId,
        });
      }
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002' &&
        clientRequestId
      ) {
        const prior = await findClientScanReceipt(
          this.prisma,
          employee.id,
          clientRequestId,
        );
        if (prior) return prior;
      }
      throw error;
    }
  }
}
