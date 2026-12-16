import { ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { PagedResult, QrScanDto, QrScanQuery } from '@nawba/shared';
import { resolveAccessScope } from '../common/auth/access';
import type { AuthUser } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { SCAN_INCLUDE, toQrScanDto } from './qr.records';

/** Queries paginated QR scan audit history within the caller's branch or org scope. */
@Injectable()
export class QrScanListService {
  constructor(private readonly prisma: PrismaService) {}

  /** Returns filtered and paginated QR scan records for managers and HR. */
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
    const where = await this.buildWhere(query, user, scope);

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

    return { items: items.map(toQrScanDto), total, page, pageSize };
  }

  private async buildWhere(
    query: QrScanQuery,
    user: AuthUser,
    scope: ReturnType<typeof resolveAccessScope>,
  ): Promise<Prisma.AttendanceQrScanWhereInput> {
    const where: Prisma.AttendanceQrScanWhereInput = {
      organizationId: user.organizationId,
      ...(query.employeeId ? { employeeId: query.employeeId } : {}),
      ...(query.result ? { result: query.result } : {}),
    };

    if (scope === 'branch') {
      if (!user.branchId) throw new ForbiddenException('Branch scope required');
      if (query.branchId && query.branchId !== user.branchId) {
        throw new ForbiddenException('Branch access denied');
      }
      where.branchId = user.branchId;
    } else if (query.branchId) {
      const branch = await this.prisma.branch.findUnique({
        where: { id: query.branchId },
        select: { id: true, organizationId: true },
      });
      if (!branch || branch.organizationId !== user.organizationId) {
        throw new ForbiddenException('Branch access denied');
      }
      where.branchId = branch.id;
    }

    if (query.from || query.to) {
      where.occurredAt = {
        ...(query.from ? { gte: new Date(`${query.from}T00:00:00.000Z`) } : {}),
        ...(query.to ? { lte: new Date(`${query.to}T23:59:59.999Z`) } : {}),
      };
    }

    if (query.search) {
      where.employee = {
        is: {
          OR: [
            { fullName: { contains: query.search, mode: 'insensitive' } },
            { employeeNumber: { contains: query.search, mode: 'insensitive' } },
          ],
        },
      };
    }

    return where;
  }
}
