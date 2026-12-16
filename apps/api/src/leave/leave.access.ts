import {
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { resolveAccessScope } from '../common/auth/access';
import type { AuthUser } from '../common/auth/auth-user';
import type { PrismaService } from '../prisma/prisma.service';

export async function resolveLeaveEmployeeIds(
  prisma: PrismaService,
  user: AuthUser,
  employeeId?: string,
): Promise<string[]> {
  const scope = resolveAccessScope(user);

  if (scope === 'self') {
    if (!user.employeeId) {
      throw new ForbiddenException('Employee account is not linked');
    }
    if (employeeId && employeeId !== user.employeeId) {
      throw new ForbiddenException('Employee access denied');
    }
    return [user.employeeId];
  }

  if (employeeId) {
    const employee = await prisma.employee.findUnique({
      where: { id: employeeId },
      select: { id: true, organizationId: true, branchId: true },
    });

    if (!employee || employee.organizationId !== user.organizationId) {
      throw new NotFoundException('Employee not found');
    }

    if (scope === 'branch' && employee.branchId !== user.branchId) {
      throw new ForbiddenException('Branch access denied');
    }

    return [employee.id];
  }

  const where: Prisma.EmployeeWhereInput = {
    organizationId: user.organizationId,
    ...(scope === 'branch'
      ? { branchId: user.branchId ?? '__none__' }
      : {}),
  };

  const employees = await prisma.employee.findMany({
    where,
    select: { id: true },
  });

  return employees.map((employee) => employee.id);
}
