import { NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../common/auth/auth-user';
import type { PrismaService } from '../prisma/prisma.service';
import { OrganizationsService } from './organizations.service';

const ORG_ID = '00000000-0000-0000-0000-000000000001';

const orgUser: AuthUser = {
  userId: 'user-1',
  organizationId: ORG_ID,
  roles: ['company_admin'],
};

const branchManager: AuthUser = {
  userId: 'user-2',
  organizationId: ORG_ID,
  branchId: 'branch-1',
  roles: ['branch_manager'],
};

describe('OrganizationsService', () => {
  const create = jest.fn();
  const findMany = jest.fn();
  const findUnique = jest.fn();
  const prisma = {
    organization: { create, findMany, findUnique },
  } as unknown as PrismaService;
  const service = new OrganizationsService(prisma);

  beforeEach(() => jest.clearAllMocks());

  it('creates an organization', async () => {
    create.mockResolvedValue({ id: 'org-1', name: 'Solution Maxi' });

    await expect(
      service.create({
        name: 'Solution Maxi',
        timezone: 'Africa/Algiers',
        language: 'ar',
      }),
    ).resolves.toEqual({ id: 'org-1', name: 'Solution Maxi' });
  });

  it('throws when the organization is missing', async () => {
    findUnique.mockResolvedValue(null);

    await expect(
      service.findOne(ORG_ID, orgUser),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('limits branch-scoped users to their own branch', async () => {
    findUnique.mockResolvedValue({ id: ORG_ID, branches: [] });

    await service.findOne(ORG_ID, branchManager);

    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        include: {
          branches: { where: { id: 'branch-1' } },
        },
      }),
    );
  });
});
