import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, type AttendanceEventType } from '@prisma/client';
import type {
  PagedResult,
  QrCodeDto,
  QrCodeStatus,
  QrScanAction,
  QrScanDto,
  QrScanInput,
  QrScanQuery,
  QrScanResponse,
  QrScanResult,
} from '@workforce/shared';
import QRCode from 'qrcode';
import { AuditService } from '../audit/audit.service';
import { AttendanceService } from '../attendance/attendance.service';
import {
  assertBranchAccess,
  resolveAccessScope,
} from '../common/auth/access';
import type { AuthUser } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import {
  InvalidQrTokenError,
  QrTokenService,
  type QrTokenPayload,
} from './qr-token.service';

const EMPLOYEE_SELECT = {
  id: true,
  organizationId: true,
  branchId: true,
  fullName: true,
  employeeNumber: true,
  status: true,
} satisfies Prisma.EmployeeSelect;

type EmployeeRecord = Prisma.EmployeeGetPayload<{
  select: typeof EMPLOYEE_SELECT;
}>;

const SCAN_INCLUDE = {
  employee: { select: { fullName: true, employeeNumber: true } },
  branch: { select: { name: true } },
} satisfies Prisma.AttendanceQrScanInclude;

type ScanRecord = Prisma.AttendanceQrScanGetPayload<{
  include: typeof SCAN_INCLUDE;
}>;

const DUPLICATE_WINDOW_MS = 60_000;

class QrConflictError extends Error {}

@Injectable()
export class QrService {
  private readonly webAppUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly tokens: QrTokenService,
    private readonly attendance: AttendanceService,
    config: ConfigService,
  ) {
    this.webAppUrl = (
      config.get<string>('WEB_APP_URL') ?? 'http://localhost:3002'
    ).replace(/\/+$/, '');
  }

  async listCodes(user: AuthUser): Promise<QrCodeDto[]> {
    const scope = resolveAccessScope(user);

    if (scope === 'self') {
      throw new ForbiddenException('QR administration denied');
    }

    if (scope === 'branch' && !user.branchId) {
      throw new ForbiddenException('Branch scope required');
    }

    const branches = await this.prisma.branch.findMany({
      where: {
        organizationId: user.organizationId,
        ...(scope === 'branch' ? { id: user.branchId } : {}),
      },
      orderBy: { name: 'asc' },
      include: {
        qrCodes: {
          include: {
            tokens: {
              orderBy: { createdAt: 'desc' },
              take: 10,
            },
          },
        },
      },
    });

    return Promise.all(
      branches.map((branch) =>
        this.toCodeDto(
          branch,
          branch.qrCodes[0] ?? null,
          branch.qrCodes[0]?.tokens ?? [],
        ),
      ),
    );
  }

  async refresh(branchId: string, user: AuthUser): Promise<QrCodeDto> {
    const branch = await this.requireBranch(branchId, user);
    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + this.tokens.ttlSeconds * 1000,
    );

    const result = await this.prisma.$transaction(async (tx) => {
      const code = await tx.attendanceQrCode.upsert({
        where: { branchId: branch.id },
        update: { status: 'active' },
        create: {
          organizationId: branch.organizationId,
          branchId: branch.id,
        },
      });

      await tx.attendanceQrToken.updateMany({
        where: {
          qrCodeId: code.id,
          supersededAt: null,
          usedAt: null,
        },
        data: { supersededAt: now },
      });

      const token = await tx.attendanceQrToken.create({
        data: {
          qrCodeId: code.id,
          organizationId: branch.organizationId,
          branchId: branch.id,
          expiresAt,
        },
      });

      return { code, token };
    });

    await this.audit.record({
      organizationId: branch.organizationId,
      branchId: branch.id,
      actorUserId: user.userId,
      actorRole: user.roles.join(','),
      action: 'attendance.qr.refreshed',
      entityType: 'attendance_qr_code',
      entityId: result.code.id,
      metadata: {
        tokenId: result.token.id,
        expiresAt: result.token.expiresAt.toISOString(),
      },
    });

    return this.toCodeDto(
      branch,
      result.code,
      [result.token],
    );
  }

  async disable(branchId: string, user: AuthUser): Promise<QrCodeDto> {
    const branch = await this.requireBranch(branchId, user);
    const existing = await this.prisma.attendanceQrCode.findUnique({
      where: { branchId: branch.id },
    });

    if (!existing) {
      throw new NotFoundException('QR code not found');
    }

    const now = new Date();
    const code = await this.prisma.$transaction(async (tx) => {
      await tx.attendanceQrToken.updateMany({
        where: {
          qrCodeId: existing.id,
          supersededAt: null,
          usedAt: null,
        },
        data: { supersededAt: now },
      });

      return tx.attendanceQrCode.update({
        where: { id: existing.id },
        data: { status: 'disabled' },
      });
    });

    await this.audit.record({
      organizationId: branch.organizationId,
      branchId: branch.id,
      actorUserId: user.userId,
      actorRole: user.roles.join(','),
      action: 'attendance.qr.disabled',
      entityType: 'attendance_qr_code',
      entityId: code.id,
      metadata: { status: 'disabled' },
    });

    return this.toCodeDto(branch, code, []);
  }

  async scan(
    input: QrScanInput,
    user: AuthUser,
  ): Promise<QrScanResponse> {
    const employee = await this.requireEmployee(user);
    const now = new Date();

    if (input.clientRequestId) {
      const existing = await this.prisma.attendanceQrScan.findUnique({
        where: {
          employeeId_clientRequestId: {
            employeeId: employee.id,
            clientRequestId: input.clientRequestId,
          },
        },
        include: SCAN_INCLUDE,
      });

      if (existing) {
        return this.toScanResponse(existing, true);
      }
    }

    let payload: QrTokenPayload;

    try {
      payload = this.tokens.verify(input.token);
    } catch (error) {
      return this.reject({
        employee,
        now,
        result: 'invalid_token',
        reason:
          error instanceof InvalidQrTokenError
            ? error.message
            : 'Invalid QR token',
        clientRequestId: input.clientRequestId,
      });
    }

    if (payload.orgId !== employee.organizationId) {
      return this.reject({
        employee,
        now,
        result: 'invalid_token',
        reason: 'QR token belongs to another organization',
        clientRequestId: input.clientRequestId,
      });
    }

    const token = await this.prisma.attendanceQrToken.findUnique({
      where: { id: payload.jti },
      include: { qrCode: true },
    });

    if (
      !token ||
      token.qrCodeId !== payload.qrId ||
      token.organizationId !== payload.orgId ||
      token.branchId !== payload.branchId
    ) {
      return this.reject({
        employee,
        now,
        result: 'invalid_token',
        reason: 'QR token is not recognized',
        clientRequestId: input.clientRequestId,
      });
    }

    if (token.usedAt) {
      if (token.usedByEmployeeId === employee.id) {
        const prior = await this.prisma.attendanceQrScan.findFirst({
          where: {
            tokenId: token.id,
            employeeId: employee.id,
            result: 'success',
          },
          include: SCAN_INCLUDE,
          orderBy: { occurredAt: 'desc' },
        });

        if (prior) {
          return this.toScanResponse(prior, true);
        }
      }

      return this.reject({
        employee,
        now,
        token,
        result: 'replayed',
        reason: 'QR code has already been used',
        clientRequestId: input.clientRequestId,
      });
    }

    if (token.supersededAt) {
      return this.reject({
        employee,
        now,
        token,
        result: 'replayed',
        reason: 'QR code was replaced by a newer code',
        clientRequestId: input.clientRequestId,
      });
    }

    if (token.expiresAt.getTime() <= now.getTime()) {
      return this.reject({
        employee,
        now,
        token,
        result: 'expired',
        reason: 'QR code has expired',
        clientRequestId: input.clientRequestId,
      });
    }

    if (token.qrCode.status === 'disabled') {
      return this.reject({
        employee,
        now,
        token,
        result: 'disabled',
        reason: 'QR code is disabled',
        clientRequestId: input.clientRequestId,
      });
    }

    if (employee.status !== 'active') {
      return this.reject({
        employee,
        now,
        token,
        result: 'employee_inactive',
        reason: 'Employee account is not active',
        clientRequestId: input.clientRequestId,
      });
    }

    if (employee.branchId !== token.branchId) {
      return this.reject({
        employee,
        now,
        token,
        result: 'wrong_branch',
        reason: 'QR code belongs to another branch',
        clientRequestId: input.clientRequestId,
      });
    }

    const recent = await this.prisma.attendanceQrScan.findFirst({
      where: {
        employeeId: employee.id,
        result: 'success',
        occurredAt: {
          gte: new Date(now.getTime() - DUPLICATE_WINDOW_MS),
        },
      },
    });

    if (recent) {
      return this.reject({
        employee,
        now,
        token,
        result: 'duplicate',
        reason: 'A scan was recorded moments ago',
        clientRequestId: input.clientRequestId,
      });
    }

    const shift = await this.attendance.resolveShiftWindow(
      employee.id,
      now,
    );

    if (!shift) {
      return this.reject({
        employee,
        now,
        token,
        result: 'off_shift',
        reason: 'No assigned shift window covers this time',
        clientRequestId: input.clientRequestId,
      });
    }

    const next = await this.resolveNextAction(employee.id, shift);

    if (!next.action) {
      return this.reject({
        employee,
        now,
        token,
        result: 'invalid_sequence',
        reason: next.reason ?? 'Invalid attendance sequence',
        clientRequestId: input.clientRequestId,
      });
    }

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const claimed = await tx.attendanceQrToken.updateMany({
          where: {
            id: token.id,
            usedAt: null,
            supersededAt: null,
            expiresAt: { gt: now },
          },
          data: {
            usedAt: now,
            usedByEmployeeId: employee.id,
          },
        });

        if (claimed.count !== 1) {
          throw new QrConflictError();
        }

        const event = await tx.attendanceEvent.create({
          data: {
            organizationId: employee.organizationId,
            branchId: token.branchId,
            employeeId: employee.id,
            type: next.action as AttendanceEventType,
            source: 'qr',
            occurredAt: now,
            deviceId: 'branch-qr',
            reason: 'Verified branch QR scan',
            createdByUserId: user.userId,
          },
        });

        const scan = await tx.attendanceQrScan.create({
          data: {
            organizationId: employee.organizationId,
            branchId: token.branchId,
            employeeId: employee.id,
            qrCodeId: token.qrCodeId,
            tokenId: token.id,
            action: next.action,
            result: 'success',
            eventId: event.id,
            clientRequestId: input.clientRequestId ?? null,
            occurredAt: now,
          },
          include: SCAN_INCLUDE,
        });

        return { scan, event };
      });

      try {
        await this.attendance.recalculateVerifiedEmployee(
          employee.id,
          next.date,
        );
      } catch {
        // The attendance event is the source of truth. A failed derived
        // session recalculation must not cause a client retry that would
        // look like a replay.
      }

      return this.toScanResponse(created.scan, false);
    } catch (error) {
      if (error instanceof QrConflictError) {
        return this.reject({
          employee,
          now,
          token,
          result: 'replayed',
          reason: 'QR code was already used',
          clientRequestId: input.clientRequestId,
        });
      }

      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002' &&
        input.clientRequestId
      ) {
        const existing = await this.prisma.attendanceQrScan.findUnique({
          where: {
            employeeId_clientRequestId: {
              employeeId: employee.id,
              clientRequestId: input.clientRequestId,
            },
          },
          include: SCAN_INCLUDE,
        });

        if (existing) {
          return this.toScanResponse(existing, true);
        }
      }

      throw error;
    }
  }

  async listScans(
    query: QrScanQuery,
    user: AuthUser,
  ): Promise<PagedResult<QrScanDto>> {
    const scope = resolveAccessScope(user);

    if (scope === 'self') {
      throw new ForbiddenException('Scan history access denied');
    }

    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Prisma.AttendanceQrScanWhereInput = {
      organizationId: user.organizationId,
    };

    if (scope === 'branch') {
      if (!user.branchId) {
        throw new ForbiddenException('Branch scope required');
      }
      if (query.branchId && query.branchId !== user.branchId) {
        throw new ForbiddenException('Branch access denied');
      }
      where.branchId = user.branchId;
    } else if (query.branchId) {
      const branch = await this.prisma.branch.findUnique({
        where: { id: query.branchId },
        select: { id: true, organizationId: true },
      });

      if (
        !branch ||
        branch.organizationId !== user.organizationId
      ) {
        throw new ForbiddenException('Branch access denied');
      }
      where.branchId = branch.id;
    }

    if (query.employeeId) {
      where.employeeId = query.employeeId;
    }

    if (query.result) {
      where.result = query.result;
    }

    if (query.from || query.to) {
      where.occurredAt = {
        ...(query.from
          ? { gte: new Date(`${query.from}T00:00:00.000Z`) }
          : {}),
        ...(query.to
          ? { lte: new Date(`${query.to}T23:59:59.999Z`) }
          : {}),
      };
    }

    if (query.search) {
      where.employee = {
        is: {
          OR: [
            {
              fullName: {
                contains: query.search,
                mode: 'insensitive',
              },
            },
            {
              employeeNumber: {
                contains: query.search,
                mode: 'insensitive',
              },
            },
          ],
        },
      };
    }

    const [items, total] = await Promise.all([
      this.prisma.attendanceQrScan.findMany({
        where,
        include: SCAN_INCLUDE,
        orderBy: { occurredAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.attendanceQrScan.count({ where }),
    ]);

    return {
      items: items.map((item) => this.toScanDto(item)),
      total,
      page,
      pageSize,
    };
  }

  private async requireEmployee(
    user: AuthUser,
  ): Promise<EmployeeRecord> {
    if (!user.employeeId) {
      throw new ForbiddenException(
        'Employee account is not linked to an employee record',
      );
    }

    const employee = await this.prisma.employee.findUnique({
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

  private async requireBranch(branchId: string, user: AuthUser) {
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
    });

    if (!branch) {
      throw new NotFoundException('Branch not found');
    }

    assertBranchAccess(user, branch.organizationId, branch.id);
    return branch;
  }

  private async resolveNextAction(
    employeeId: string,
    window: { date: string; start: Date; end: Date },
  ): Promise<{
    action: QrScanAction | null;
    date: string;
    reason: string | null;
  }> {
    const events = await this.prisma.attendanceEvent.findMany({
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

  private async reject(input: {
    employee: EmployeeRecord;
    now: Date;
    token?: {
      id: string;
      qrCodeId: string;
      branchId: string;
    } | null;
    result: QrScanResult;
    reason: string;
    clientRequestId?: string;
  }): Promise<QrScanResponse> {
    try {
      const scan = await this.prisma.attendanceQrScan.create({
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

      return this.toScanResponse(scan, false);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002' &&
        input.clientRequestId
      ) {
        const existing = await this.prisma.attendanceQrScan.findUnique({
          where: {
            employeeId_clientRequestId: {
              employeeId: input.employee.id,
              clientRequestId: input.clientRequestId,
            },
          },
          include: SCAN_INCLUDE,
        });

        if (existing) {
          return this.toScanResponse(existing, true);
        }
      }

      throw error;
    }
  }

  private async toCodeDto(
    branch: { id: string; organizationId: string; name: string; updatedAt: Date },
    code: {
      id: string;
      status: string;
      updatedAt: Date;
    } | null,
    tokens: Array<{
      id: string;
      expiresAt: Date;
      usedAt: Date | null;
      supersededAt: Date | null;
    }>,
  ): Promise<QrCodeDto> {
    const now = new Date();
    const activeToken = code
      ? tokens.find(
          (token) =>
            !token.usedAt &&
            !token.supersededAt &&
            token.expiresAt.getTime() > now.getTime(),
        ) ?? null
      : null;

    let tokenValue: string | null = null;
    let scanUrl: string | null = null;
    let svg: string | null = null;

    if (code && code.status === 'active' && activeToken) {
      tokenValue = this.tokens.createToken({
        jti: activeToken.id,
        qrId: code.id,
        organizationId: branch.organizationId,
        branchId: branch.id,
        expiresAt: activeToken.expiresAt,
      });
      scanUrl = `${this.webAppUrl}/scan#token=${encodeURIComponent(
        tokenValue,
      )}`;
      svg = await QRCode.toString(scanUrl, {
        type: 'svg',
        margin: 1,
        width: 320,
        errorCorrectionLevel: 'M',
      });
    }

    return {
      id: code?.id ?? null,
      organizationId: branch.organizationId,
      branchId: branch.id,
      branchName: branch.name,
      status: (code?.status as QrCodeStatus | undefined) ?? 'disabled',
      token: tokenValue,
      tokenExpiresAt: activeToken?.expiresAt.toISOString() ?? null,
      scanUrl,
      svg,
      updatedAt: (code?.updatedAt ?? branch.updatedAt).toISOString(),
    };
  }

  private toScanResponse(
    scan: ScanRecord,
    reconciled: boolean,
  ): QrScanResponse {
    return {
      scanId: scan.id,
      result: scan.result as QrScanResult,
      action: scan.action as QrScanAction | null,
      eventId: scan.eventId,
      occurredAt: scan.occurredAt.toISOString(),
      reconciled,
    };
  }

  private toScanDto(scan: ScanRecord): QrScanDto {
    return {
      id: scan.id,
      employeeId: scan.employeeId,
      employeeName: scan.employee.fullName,
      employeeNumber: scan.employee.employeeNumber,
      branchId: scan.branchId,
      branchName: scan.branch?.name ?? null,
      action: scan.action as QrScanAction | null,
      result: scan.result as QrScanResult,
      reason: scan.reason,
      eventId: scan.eventId,
      occurredAt: scan.occurredAt.toISOString(),
    };
  }
}
