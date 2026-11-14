import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateBranchInput,
  UpdateBranchInput,
} from '@workforce/shared';
import { AuditService } from '../audit/audit.service';
import {
  assertBranchAccess,
  assertOrganizationAccess,
  canAccessAllBranches,
} from '../common/auth/access';
import type { AuthUser } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';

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
      organizationId: branch.organizationId,
      branchId: branch.id,
      actorUserId: user.userId,
      actorRole: user.roles.join(','),
      action: 'branch.created',
      entityType: 'branch',
      entityId: branch.id,
      after: { name: branch.name, address: branch.address },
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

  async findOne(id: string, user: AuthUser) {
    const branch = await this.prisma.branch.findUnique({ where: { id } });

    if (!branch) {
      throw new NotFoundException('Branch not found');
    }

    assertBranchAccess(user, branch.organizationId, branch.id);
    return branch;
  }

  async update(
    id: string,
    input: UpdateBranchInput,
    user: AuthUser,
  ) {
    const branch = await this.prisma.branch.findUnique({
      where: { id },
    });

    if (!branch) {
      throw new NotFoundException('Branch not found');
    }

    assertOrganizationAccess(user, branch.organizationId);

    const updated = await this.prisma.branch.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.address !== undefined
          ? { address: input.address }
          : {}),
      },
    });

    await this.audit.record({
      organizationId: branch.organizationId,
      branchId: branch.id,
      actorUserId: user.userId,
      actorRole: user.roles.join(','),
      action: 'branch.updated',
      entityType: 'branch',
      entityId: branch.id,
      before: { name: branch.name, address: branch.address },
      after: { name: updated.name, address: updated.address },
    });

    return updated;
  }
}
