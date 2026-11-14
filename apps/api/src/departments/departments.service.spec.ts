import {
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/auth/auth-user';
import type { PrismaService } from '../prisma/prisma.service';
import { DepartmentsService } from './departments.service';

const managerUser: AuthUser = {
  userId: 'user-1',
  organizationId: 'org-1',
  branchId: 'branch-1',
  roles: ['branch_manager'],
};

describe('DepartmentsService access control', () => {
  const branchFindUnique = jest.fn();
  const departmentFindUnique = jest.fn();
  const create = jest.fn();
  const update = jest.fn();
  const auditRecord = jest.fn();
  const prisma = {
    branch: { findUnique: branchFindUnique },
    department: {
      findUnique: departmentFindUnique,
      create,
      update,
    },
  } as unknown as PrismaService;
  const audit = { record: auditRecord } as unknown as AuditService;
  const service = new DepartmentsService(prisma, audit);

  beforeEach(() => {
    jest.clearAllMocks();
    auditRecord.mockResolvedValue(undefined);
  });

  it('rejects a branch from another organization', async () => {
    branchFindUnique.mockResolvedValue({
      id: 'branch-1',
      organizationId: 'org-2',
    });

    await expect(
      service.create(
        {
          organizationId: 'org-1',
          branchId: 'branch-1',
          name: 'Sales',
        },
        managerUser,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('creates a department in the manager branch and audits it', async () => {
    branchFindUnique.mockResolvedValue({
      id: 'branch-1',
      organizationId: 'org-1',
    });
    create.mockResolvedValue({
      id: 'dept-1',
      organizationId: 'org-1',
      branchId: 'branch-1',
      name: 'Sales',
    });

    await expect(
      service.create(
        {
          organizationId: 'org-1',
          branchId: 'branch-1',
          name: 'Sales',
        },
        managerUser,
      ),
    ).resolves.toEqual(
      expect.objectContaining({ id: 'dept-1' }),
    );
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'department.created' }),
    );
  });

  it('rejects updating a department from another branch', async () => {
    departmentFindUnique.mockResolvedValue({
      id: 'dept-1',
      organizationId: 'org-1',
      branchId: 'branch-2',
      name: 'Sales',
    });

    await expect(
      service.update('dept-1', { name: 'Retail' }, managerUser),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('updates a department in the manager branch and audits it', async () => {
    departmentFindUnique.mockResolvedValue({
      id: 'dept-1',
      organizationId: 'org-1',
      branchId: 'branch-1',
      name: 'Sales',
    });
    update.mockResolvedValue({
      id: 'dept-1',
      organizationId: 'org-1',
      branchId: 'branch-1',
      name: 'Retail',
    });

    const result = await service.update(
      'dept-1',
      { name: 'Retail' },
      managerUser,
    );

    expect(result.name).toBe('Retail');
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'department.updated' }),
    );
  });
});
