import { ForbiddenException } from '@nestjs/common';
import type { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/auth/auth-user';
import type { PrismaService } from '../prisma/prisma.service';
import { BranchesService } from './branches.service';

const companyAdmin: AuthUser = {
  userId: 'user-admin',
  organizationId: 'org-1',
  roles: ['company_admin'],
};

const branchManager: AuthUser = {
  userId: 'user-manager',
  organizationId: 'org-1',
  branchId: 'branch-1',
  roles: ['branch_manager'],
};

const branchRecord = {
  id: 'branch-1',
  organizationId: 'org-1',
  name: 'Main',
  address: 'Algiers',
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

describe('BranchesService', () => {
  const findMany = jest.fn();
  const findUnique = jest.fn();
  const create = jest.fn();
  const update = jest.fn();
  const auditRecord = jest.fn();

  const prisma = {
    branch: { findMany, findUnique, create, update },
  } as unknown as PrismaService;
  const audit = { record: auditRecord } as unknown as AuditService;
  const service = new BranchesService(prisma, audit);

  beforeEach(() => {
    jest.clearAllMocks();
    auditRecord.mockResolvedValue(undefined);
    findMany.mockResolvedValue([]);
    findUnique.mockResolvedValue(branchRecord);
    update.mockResolvedValue({ ...branchRecord, name: 'Renamed' });
  });

  it('lists all organization branches for a company administrator', async () => {
    await service.findAll('org-1', companyAdmin);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: 'org-1' },
      }),
    );
  });

  it('scopes a branch manager to their own branch', async () => {
    await service.findAll('org-1', branchManager);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: 'org-1', id: 'branch-1' },
      }),
    );
  });

  it('rejects reading a branch from another organization', async () => {
    findUnique.mockResolvedValue({
      ...branchRecord,
      organizationId: 'org-2',
    });

    await expect(
      service.findOne('branch-1', companyAdmin),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects creating a branch outside the administrator organization', async () => {
    await expect(
      service.create(
        { organizationId: 'org-2', name: 'Other' },
        companyAdmin,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects updating a branch from another organization', async () => {
    findUnique.mockResolvedValue({
      ...branchRecord,
      organizationId: 'org-2',
    });

    await expect(
      service.update('branch-1', { name: 'Other' }, companyAdmin),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('stores and audits the position of a branch', async () => {
    const position = { latitude: 36.7538, longitude: 3.0588 };
    update.mockResolvedValue({ ...branchRecord, ...position });

    await service.update('branch-1', position, companyAdmin);

    expect(update).toHaveBeenCalledWith({
      where: { id: 'branch-1' },
      data: position,
    });
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        after: expect.objectContaining(position),
      }),
    );
  });

  it('updates a branch and writes an audit row', async () => {
    const result = await service.update(
      'branch-1',
      { name: 'Renamed' },
      companyAdmin,
    );

    expect(result.name).toBe('Renamed');
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'branch.updated' }),
    );
  });
});
