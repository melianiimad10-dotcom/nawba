import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CreateOrganizationInput } from '@workforce/shared';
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
