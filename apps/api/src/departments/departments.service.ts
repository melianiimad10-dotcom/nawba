import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  CreateDepartmentInput,
  UpdateDepartmentInput,
} from '@workforce/shared';
import { AuditService } from '../audit/audit.service';
import { assertBranchAccess } from '../common/auth/access';
import type { AuthUser } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class DepartmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(input: CreateDepartmentInput, user: AuthUser) {
    const branch = await this.prisma.branch.findUnique({
      where: { id: input.branchId },
      select: { id: true, organizationId: true },
    });

    if (!branch || branch.organizationId !== input.organizationId) {
      throw new NotFoundException('Branch not found');
    }

    assertBranchAccess(user, input.organizationId, input.branchId);

    const department = await this.prisma.department.create({
      data: input,
    });

    await this.audit.record({
      organizationId: department.organizationId,
      branchId: department.branchId,
      actorUserId: user.userId,
      actorRole: user.roles.join(','),
      action: 'department.created',
      entityType: 'department',
      entityId: department.id,
      after: { name: department.name },
    });

    return department;
  }

  async findAll(branchId: string, user: AuthUser) {
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
    });

    if (!branch) {
      throw new NotFoundException('Branch not found');
    }

    assertBranchAccess(user, branch.organizationId, branch.id);

    return this.prisma.department.findMany({
      where: { branchId },
      orderBy: { createdAt: 'asc' },
    });
  }

  async findOne(id: string, user: AuthUser) {
    const department = await this.prisma.department.findUnique({
      where: { id },
    });

    if (!department) {
      throw new NotFoundException('Department not found');
    }

    assertBranchAccess(
      user,
      department.organizationId,
      department.branchId,
    );
    return department;
  }

  async update(
    id: string,
    input: UpdateDepartmentInput,
    user: AuthUser,
  ) {
    const department = await this.prisma.department.findUnique({
      where: { id },
    });

    if (!department) {
      throw new NotFoundException('Department not found');
    }

    assertBranchAccess(
      user,
      department.organizationId,
      department.branchId,
    );

    const updated = await this.prisma.department.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
      },
    });

    await this.audit.record({
      organizationId: department.organizationId,
      branchId: department.branchId,
      actorUserId: user.userId,
      actorRole: user.roles.join(','),
      action: 'department.updated',
      entityType: 'department',
      entityId: department.id,
      before: { name: department.name },
      after: { name: updated.name },
    });

    return updated;
  }
}
