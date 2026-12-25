import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateOrganizationInput, OrganizationKindInput } from '@nawba/shared';
import { auditActor } from '../audit/audit.service';
import {
  assertOrganizationAccess,
  resolveAccessScope,
} from '../common/auth/access';
import type { AuthUser } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class OrganizationsService {
  constructor(private readonly prisma: PrismaService) {}

  create(input: CreateOrganizationInput) {
    return this.prisma.organization.create({ data: input });
  }

  findAll() {
    return this.prisma.organization.findMany({
      orderBy: { createdAt: 'asc' },
    });
  }

  /** Changes words and menus only. Nothing recorded is modified. */
  async setKind({ kind }: OrganizationKindInput, user: AuthUser): Promise<OrganizationKindInput> {
    const { organizationId } = user;
    await this.prisma.$transaction(async (tx) => {
      const [current] = await tx.$queryRaw<OrganizationKindInput[]>`
        SELECT "kind"::text AS "kind" FROM "organizations"
        WHERE "id" = ${organizationId}::uuid FOR UPDATE`;
      if (!current) throw new NotFoundException('Organization not found');
      if (current.kind === kind) return;
      await tx.organization.update({ where: { id: organizationId }, data: { kind } });
      await tx.auditLog.create({
        data: {
          organizationId,
          ...auditActor(user),
          action: 'organization.kind_changed',
          entityType: 'organization',
          entityId: organizationId,
          before: { kind: current.kind },
          after: { kind },
        },
      });
    });
    return { kind };
  }

  async findOne(id: string, user: AuthUser) {
    assertOrganizationAccess(user, id);
    const scope = resolveAccessScope(user);
    const branchId = user.branchId;

    if (scope === 'self') {
      throw new ForbiddenException('Organization access denied');
    }

    if (scope === 'branch' && !branchId) {
      throw new ForbiddenException('Branch scope required');
    }

    const organization = await this.prisma.organization.findUnique({
      where: { id },
      include: {
        branches:
          scope === 'global' || scope === 'organization'
            ? true
            : { where: { id: branchId as string } },
      },
    });

    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    return organization;
  }
}
