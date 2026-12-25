import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { EmployeeFileViewPage, FileViewPage } from '@nawba/shared';
import type { AuthUser } from '../common/auth';
import { PrismaService } from '../prisma/prisma.service';

const PAGE_SIZE = 20;

/** Reads the register of opened files. Nothing here changes it. */
@Injectable()
export class FileViewsService {
  constructor(private readonly prisma: PrismaService) {}

  /** The caller's own register: the role is shown, not the name. */
  async mine(user: AuthUser, page: number): Promise<FileViewPage> {
    const { organizationId, employeeId } = user;
    if (!employeeId) return { items: [], total: 0, page, pageSize: PAGE_SIZE };
    return this.page({ organizationId, employeeId }, page, false);
  }

  /** Register of an employee of the caller's organization, with names. */
  async ofEmployee(
    employeeId: string,
    { organizationId }: AuthUser,
    page: number,
  ): Promise<EmployeeFileViewPage> {
    const employee = await this.prisma.employee.findFirst({
      where: { id: employeeId, organizationId },
      select: { fullName: true, employeeNumber: true },
    });
    if (!employee) throw new NotFoundException('Employee not found');
    const views = await this.page({ organizationId, employeeId }, page, true);
    return { ...views, employee };
  }

  private async page(
    where: Prisma.EmployeeFileViewWhereInput,
    page: number,
    showName: boolean,
  ): Promise<FileViewPage> {
    const [rows, total] = await Promise.all([
      this.prisma.employeeFileView.findMany({
        where,
        orderBy: [{ openedAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: {
          id: true,
          section: true,
          viewerRole: true,
          openedAt: true,
          user: { select: { fullName: true } },
        },
      }),
      this.prisma.employeeFileView.count({ where }),
    ]);
    return {
      items: rows.map(({ user, openedAt, ...row }) => ({
        ...row,
        viewerName: showName ? user.fullName : null,
        openedAt: openedAt.toISOString(),
      })),
      total,
      page,
      pageSize: PAGE_SIZE,
    };
  }
}
