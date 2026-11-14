import { ForbiddenException } from '@nestjs/common';
import type { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/auth/auth-user';
import type { PrismaService } from '../prisma/prisma.service';
import { SelfServiceService } from './self-service.service';

const ORG_ID = 'org-1';
const BRANCH_ID = 'branch-1';

const employeeUser: AuthUser = {
  userId: 'user-1',
  organizationId: ORG_ID,
  branchId: BRANCH_ID,
  employeeId: 'emp-1',
  roles: ['employee'],
};

const dbUser = {
  id: 'user-1',
  email: 'employee@example.test',
  fullName: 'Employee One',
  organizationId: ORG_ID,
  branchId: BRANCH_ID,
  employeeId: 'emp-1',
  status: 'active',
  employee: {
    id: 'emp-1',
    employeeNumber: 'E-001',
    fullName: 'Employee One',
    email: null,
    phone: '0550000000',
    address: null,
    emergencyContactName: null,
    emergencyContactPhone: null,
    jobTitle: 'Developer',
    employmentType: 'full_time',
    status: 'active',
    startDate: new Date('2025-01-06T00:00:00.000Z'),
    branch: { id: BRANCH_ID, name: 'Main' },
    department: null,
  },
};

describe('SelfServiceService', () => {
  const userFindUnique = jest.fn();
  const employeeFindUnique = jest.fn();
  const employeeUpdate = jest.fn();
  const auditRecord = jest.fn();

  const prisma = {
    user: { findUnique: userFindUnique },
    employee: {
      findUnique: employeeFindUnique,
      update: employeeUpdate,
    },
  } as unknown as PrismaService;
  const audit = { record: auditRecord } as unknown as AuditService;

  const service = new SelfServiceService(prisma, audit);

  beforeEach(() => {
    jest.clearAllMocks();
    userFindUnique.mockResolvedValue(dbUser);
    employeeFindUnique.mockResolvedValue({
      id: 'emp-1',
      organizationId: ORG_ID,
      branchId: BRANCH_ID,
      phone: '0550000000',
      address: null,
      emergencyContactName: null,
      emergencyContactPhone: null,
    });
    employeeUpdate.mockResolvedValue({
      id: 'emp-1',
      phone: '0770000000',
      address: null,
      emergencyContactName: null,
      emergencyContactPhone: null,
    });
    auditRecord.mockResolvedValue(undefined);
  });

  it('returns the linked employee profile with roles', async () => {
    const profile = await service.getProfile(employeeUser);

    expect(profile.user).toEqual({
      id: 'user-1',
      email: 'employee@example.test',
      fullName: 'Employee One',
      organizationId: ORG_ID,
      branchId: BRANCH_ID,
      employeeId: 'emp-1',
      roles: ['employee'],
    });
    expect(profile.employee).toEqual(
      expect.objectContaining({
        id: 'emp-1',
        employeeNumber: 'E-001',
        startDate: '2025-01-06',
        branch: { id: BRANCH_ID, name: 'Main' },
        department: null,
      }),
    );
  });

  it('rejects an inactive account', async () => {
    userFindUnique.mockResolvedValue({ ...dbUser, status: 'inactive' });

    await expect(service.getProfile(employeeUser)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects a missing account', async () => {
    userFindUnique.mockResolvedValue(null);

    await expect(service.getProfile(employeeUser)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects a profile edit when the account is not linked', async () => {
    await expect(
      service.updateProfile(
        { phone: '0770000000' },
        { ...employeeUser, employeeId: undefined },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a profile edit for an employee from another organization', async () => {
    employeeFindUnique.mockResolvedValue({
      id: 'emp-1',
      organizationId: 'org-2',
      branchId: BRANCH_ID,
    });

    await expect(
      service.updateProfile({ phone: '0770000000' }, employeeUser),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('updates only supplied profile fields and writes an audit row', async () => {
    const profile = await service.updateProfile(
      { phone: '0770000000' },
      employeeUser,
    );

    expect(employeeUpdate).toHaveBeenCalledWith({
      where: { id: 'emp-1' },
      data: { phone: '0770000000' },
    });
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: 'user-1',
        action: 'employee.profile.updated',
        entityType: 'employee',
        entityId: 'emp-1',
        before: expect.objectContaining({ phone: '0550000000' }),
        after: expect.objectContaining({ phone: '0770000000' }),
      }),
    );
    expect(profile.employee?.phone).toBe('0550000000');
  });
});
