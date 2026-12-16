import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  QrCodeDto,
  QrCodeStatus,
} from '@nawba/shared';
import QRCode from 'qrcode';
import { AuditService, auditScope } from '../audit/audit.service';
import {
  assertBranchAccess,
  resolveAccessScope,
} from '../common/auth/access';
import type { AuthUser } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { QrTokenService } from './qr-token.service';

@Injectable()
export class QrService {
  private readonly webAppUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly tokens: QrTokenService,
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

    const tokenInclude = {
      orderBy: { createdAt: 'desc' as const },
      take: 10,
    };
    const branches = await this.prisma.branch.findMany({
      where: {
        organizationId: user.organizationId,
        ...(scope === 'branch' ? { id: user.branchId } : {}),
      },
      orderBy: { name: 'asc' },
      include: { qrCodes: { include: { tokens: tokenInclude } } },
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
      ...auditScope(user, branch.organizationId, branch.id),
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
      ...auditScope(user, branch.organizationId, branch.id),
      action: 'attendance.qr.disabled',
      entityType: 'attendance_qr_code',
      entityId: code.id,
      metadata: { status: 'disabled' },
    });

    return this.toCodeDto(branch, code, []);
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
}
