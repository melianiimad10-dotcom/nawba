import { ConflictException, ForbiddenException, Post } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  nfcBranchSchema,
  nfcScanSchema,
  type NfcScan,
  type NfcBranch,
} from '@nawba/shared';
import { punchDevice } from '../alerts/device-mark';
import { AttendanceService } from '../attendance/attendance.service';
import { AuditService, auditScope } from '../audit/audit.service';
import {
  CurrentUser,
  MANAGER_ROLES,
  ProtectedController,
  REQUESTER_ROLES,
  Roles,
  type AuthUser,
} from '../common/auth';
import { assertBranchAccess } from '../common/auth/access';
import { ValidBody } from '../common/pipes/request-params';
import { PrismaService } from '../prisma/prisma.service';
import { requireQrEmployee, resolveQrNextAction } from './qr-scan.support';
import { DUPLICATE_WINDOW_MS } from './qr.records';

@ProtectedController()
export class NfcController {
  constructor(
    private db: PrismaService,
    private attendance: AttendanceService,
    private audit: AuditService,
  ) {}

  @Post('attendance/nfc/branch')
  @Roles(...MANAGER_ROLES)
  async register(
    @ValidBody(nfcBranchSchema) input: NfcBranch,
    @CurrentUser() user: AuthUser,
  ) {
    const { branchId, digest } = input;
    const branch = await this.db.branch.findUnique({ where: { id: branchId } });
    if (!branch) throw new ForbiddenException();
    assertBranchAccess(user, branch.organizationId, branchId);
    try {
      if (digest) {
        await this.db.branchNfc.upsert({
          where: { branchId },
          create: { branchId, digest },
          update: { digest },
        });
      } else {
        await this.db.branchNfc.deleteMany({ where: { branchId } });
      }
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      )
        throw new ConflictException();
      throw err;
    }
    await this.audit.record({
      ...auditScope(user, branch.organizationId, branchId),
      action: digest ? 'attendance.nfc.registered' : 'attendance.nfc.disabled',
      entityType: 'branch',
      entityId: branchId,
      metadata: { enabled: Boolean(digest) },
    });
    return { enabled: Boolean(digest) };
  }

  @Post('attendance/nfc/scan')
  @Roles(...REQUESTER_ROLES)
  async scan(
    @ValidBody(nfcScanSchema) input: NfcScan,
    @CurrentUser() user: AuthUser,
  ) {
    // A static tag is a branch marker, never an account credential.
    const employee = await requireQrEmployee(this.db, user);
    const now = new Date();
    const shift = await this.attendance.resolveShiftWindow(employee.id, now);
    const result = await this.db.$transaction(async (tx) => {
      const employeeId = employee.id;
      await tx.$queryRaw`SELECT id FROM employees WHERE id = ${employeeId}::uuid FOR UPDATE`;
      const current = await tx.employee.findUnique({
        where: { id: employeeId },
      });
      if (
        !current ||
        current.status !== 'active' ||
        current.organizationId !== user.organizationId ||
        !current.branchId
      )
        throw new ForbiddenException();
      const branchId = current.branchId;
      const tag = await tx.branchNfc.findUnique({ where: { branchId } });
      if (!tag || tag.digest !== input.digest)
        return { result: 'unknown' } as const;
      const deviceId = 'nfc:' + input.requestId;
      const previous = await tx.attendanceEvent.findFirst({
        where: { employeeId, deviceId, source: 'rfid' },
      });
      if (previous)
        return {
          result: 'success',
          action: previous.type,
          at: previous.occurredAt,
        } as const;
      if (!shift) return { result: 'off_shift' } as const;
      const recent = await tx.attendanceEvent.findFirst({
        where: {
          employeeId,
          type: { in: ['check_in', 'check_out'] },
          occurredAt: { gte: new Date(now.getTime() - DUPLICATE_WINDOW_MS) },
        },
      });
      if (recent) return { result: 'duplicate' } as const;
      const next = await resolveQrNextAction(tx, employeeId, shift);
      if (!next.action) return { result: 'invalid_sequence' } as const;
      await tx.attendanceEvent.create({
        data: {
          organizationId: current.organizationId,
          branchId,
          employeeId,
          type: next.action,
          occurredAt: now,
          source: 'rfid',
          reason: 'NFC',
          deviceId,
          createdByUserId: user.userId,
          ...punchDevice({ organizationId: current.organizationId, employeeId }),
        },
      });
      return { result: 'success', action: next.action, at: now } as const;
    });
    if (result.result === 'success' && shift) {
      try {
        await this.attendance.recalculateVerifiedEmployee(
          employee.id,
          shift.date,
        );
      } catch {
        /* Event was committed. Never prompt a second tap to retry recalculation. */
      }
    }
    return result;
  }
}
