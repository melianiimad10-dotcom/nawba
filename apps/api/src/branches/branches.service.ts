import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Branch } from '@prisma/client';
import type {
  CreateBranchInput,
  UpdateBranchInput,
} from '@nawba/shared';
import { AuditService, auditScope } from '../audit/audit.service';
import {
  assertBranchAccess,
  assertOrganizationAccess,
  canAccessAllBranches,
} from '../common/auth/access';
import type { AuthUser } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';

/** Audited part of a branch, position on the map included. */
function auditedFields(branch: Branch) {
  const { name, address, latitude, longitude } = branch;
  return { name, address, latitude, longitude };
}

@Injectable()
export class BranchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(input: CreateBranchInput, user: AuthUser) {
    assertOrganizationAccess(user, input.organizationId);

    const branch = await this.prisma.branch.create({ data: input });

    await this.audit.record({
      ...auditScope(user, branch.organizationId, branch.id),
      action: 'branch.created',
      entityType: 'branch',
      entityId: branch.id,
      after: auditedFields(branch),
    });

    return branch;
  }

  findAll(organizationId: string, user: AuthUser) {
    assertOrganizationAccess(user, organizationId);

    const canSeeAll = canAccessAllBranches(user);
    let where: { organizationId: string; id?: string } = { organizationId };

    if (!canSeeAll) {
      if (!user.branchId) {
        throw new ForbiddenException('Branch scope required');
      }
      where = { organizationId, id: user.branchId };
    }

    return this.prisma.branch.findMany({
      where,
      orderBy: { createdAt: 'asc' },
    });
  }

  private async requireBranch(id: string) {
    const branch = await this.prisma.branch.findUnique({ where: { id } });
    if (!branch) throw new NotFoundException('Branch not found');
    return branch;
  }

  async findOne(id: string, user: AuthUser) {
    const branch = await this.requireBranch(id);

    assertBranchAccess(user, branch.organizationId, branch.id);
    return branch;
  }

  async update(
    id: string,
    input: UpdateBranchInput,
    user: AuthUser,
  ) {
    const branch = await this.requireBranch(id);

    assertOrganizationAccess(user, branch.organizationId);

    const updated = await this.prisma.branch.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.address !== undefined
          ? { address: input.address }
          : {}),
        // The schema only accepts both numbers together.
        ...(input.latitude !== undefined
          ? { latitude: input.latitude, longitude: input.longitude }
          : {}),
      },
    });

    await this.audit.record({
      ...auditScope(user, branch.organizationId, branch.id),
      action: 'branch.updated',
      entityType: 'branch',
      entityId: branch.id,
      before: auditedFields(branch),
      after: auditedFields(updated),
    });

    return updated;
  }
}
