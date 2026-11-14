import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/auth/auth-user';
import type { PrismaService } from '../prisma/prisma.service';
import { ShiftsService } from './shifts.service';

const ORG_ID = 'org-1';
const BRANCH_ID = 'branch-1';

const branchManager: AuthUser = {
  userId: 'user-manager',
  organizationId: ORG_ID,
  branchId: BRANCH_ID,
  roles: ['branch_manager'],
};

const hrUser: AuthUser = {
  userId: 'user-hr',
  organizationId: ORG_ID,
  roles: ['hr_manager'],
};

const shiftRecord = {
  id: 'shift-1',
  organizationId: ORG_ID,
  branchId: BRANCH_ID,
  name: 'Morning',
  startMinute: 480,
  endMinute: 1020,
  breakMinutes: 60,
  graceMinutes: 10,
  workingDays: [1, 2, 3, 4, 5],
  overtimeEligible: true,
  effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
  effectiveTo: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  branch: { name: 'Main' },
  _count: { assignments: 2 },
};

const employeeRecord = {
  id: 'emp-1',
  fullName: 'Employee One',
  employeeNumber: 'E-001',
  organizationId: ORG_ID,
  branchId: BRANCH_ID,
  status: 'active',
};

const assignmentRecord = {
  id: 'assignment-1',
  organizationId: ORG_ID,
  branchId: BRANCH_ID,
  employeeId: 'emp-1',
  shiftId: 'shift-1',
  effectiveFrom: new Date('2026-11-01T00:00:00.000Z'),
  effectiveTo: null,
  createdAt: new Date('2026-11-01T00:00:00.000Z'),
  employee: { fullName: 'Employee One', employeeNumber: 'E-001' },
  branch: { name: 'Main' },
  shift: { name: 'Morning' },
};

describe('ShiftsService', () => {
  const shiftFindMany = jest.fn();
  const shiftFindUnique = jest.fn();
  const shiftCreate = jest.fn();
  const shiftUpdate = jest.fn();
  const assignmentFindMany = jest.fn();
  const assignmentFindUnique = jest.fn();
  const assignmentCreate = jest.fn();
  const assignmentUpdate = jest.fn();
  const employeeFindUnique = jest.fn();
  const branchFindUnique = jest.fn();
  const auditRecord = jest.fn();

  const prisma = {
    shift: {
      findMany: shiftFindMany,
      findUnique: shiftFindUnique,
      create: shiftCreate,
      update: shiftUpdate,
    },
    shiftAssignment: {
      findMany: assignmentFindMany,
      findUnique: assignmentFindUnique,
      create: assignmentCreate,
      update: assignmentUpdate,
    },
    employee: { findUnique: employeeFindUnique },
    branch: { findUnique: branchFindUnique },
  } as unknown as PrismaService;

  const audit = { record: auditRecord } as unknown as AuditService;
  const service = new ShiftsService(prisma, audit);

  beforeEach(() => {
    jest.clearAllMocks();
    branchFindUnique.mockResolvedValue({
      id: BRANCH_ID,
      organizationId: ORG_ID,
    });
    employeeFindUnique.mockResolvedValue(employeeRecord);
    shiftFindMany.mockResolvedValue([]);
    assignmentFindMany.mockResolvedValue([]);
    shiftCreate.mockResolvedValue(shiftRecord);
    shiftUpdate.mockResolvedValue(shiftRecord);
    assignmentCreate.mockResolvedValue(assignmentRecord);
    assignmentUpdate.mockResolvedValue({
      ...assignmentRecord,
      effectiveTo: new Date('2026-11-09T00:00:00.000Z'),
    });
    auditRecord.mockResolvedValue(undefined);
  });

  it('scopes a branch manager shift list to their branch', async () => {
    await service.list({}, branchManager);

    expect(shiftFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: ORG_ID,
          branchId: BRANCH_ID,
        }),
      }),
    );
  });

  it('denies a branch manager without a branch', async () => {
    await expect(
      service.list(
        {},
        {
          userId: 'user-manager',
          organizationId: ORG_ID,
          roles: ['branch_manager'],
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('filters shifts by assignment and active date', async () => {
    await service.list(
      { employeeId: 'emp-1', activeOn: '2026-11-09' },
      branchManager,
    );

    expect(shiftFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          branchId: BRANCH_ID,
          assignments: { some: { employeeId: 'emp-1' } },
          effectiveFrom: { lte: new Date('2026-11-09T00:00:00.000Z') },
          OR: [
            { effectiveTo: null },
            {
              effectiveTo: {
                gte: new Date('2026-11-09T00:00:00.000Z'),
              },
            },
          ],
        }),
      }),
    );
  });

  it('rejects a shift branch from another organization', async () => {
    branchFindUnique.mockResolvedValue({
      id: BRANCH_ID,
      organizationId: 'org-2',
    });

    await expect(
      service.create(
        {
          organizationId: ORG_ID,
          branchId: BRANCH_ID,
          name: 'Morning',
          startMinute: 480,
          endMinute: 1020,
          breakMinutes: 60,
          graceMinutes: 10,
          workingDays: [1, 2, 3, 4, 5],
          overtimeEligible: true,
          effectiveFrom: '2026-01-01',
        },
        branchManager,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('creates a shift and writes an audit row', async () => {
    const result = await service.create(
      {
        organizationId: ORG_ID,
        branchId: BRANCH_ID,
        name: 'Morning',
        startMinute: 480,
        endMinute: 1020,
        breakMinutes: 60,
        graceMinutes: 10,
        workingDays: [1, 2, 3, 4, 5],
        overtimeEligible: true,
        effectiveFrom: '2026-01-01',
      },
      branchManager,
    );

    expect(result.assignmentCount).toBe(2);
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'shift.created' }),
    );
  });

  it('denies updating a shift from another branch', async () => {
    shiftFindUnique.mockResolvedValue({
      ...shiftRecord,
      branchId: 'branch-2',
    });

    await expect(
      service.update('shift-1', { name: 'Changed' }, branchManager),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects an update with equal start and end times', async () => {
    shiftFindUnique.mockResolvedValue(shiftRecord);

    await expect(
      service.update(
        'shift-1',
        { startMinute: 480, endMinute: 480 },
        branchManager,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects assigning a shift that belongs to another branch', async () => {
    shiftFindUnique.mockResolvedValue({
      ...shiftRecord,
      branchId: 'branch-2',
    });

    await expect(
      service.assign(
        {
          employeeId: 'emp-1',
          shiftId: 'shift-1',
          effectiveFrom: '2026-11-01',
        },
        hrUser,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('assigns a shift and writes an audit row', async () => {
    shiftFindUnique.mockResolvedValue(shiftRecord);

    const result = await service.assign(
      {
        employeeId: 'emp-1',
        shiftId: 'shift-1',
        effectiveFrom: '2026-11-01',
      },
      branchManager,
    );

    expect(result.employeeId).toBe('emp-1');
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'shift.assigned' }),
    );
  });

  it('ends an open assignment and audits it', async () => {
    assignmentFindUnique.mockResolvedValue(assignmentRecord);

    const result = await service.endAssignment(
      'assignment-1',
      branchManager,
    );

    expect(result.effectiveTo).toBe('2026-11-09');
    expect(auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'shift.assignment.ended',
      }),
    );
  });

  it('rejects ending an already ended assignment', async () => {
    assignmentFindUnique.mockResolvedValue({
      ...assignmentRecord,
      effectiveTo: new Date('2026-11-05T00:00:00.000Z'),
    });

    await expect(
      service.endAssignment('assignment-1', branchManager),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('scopes assignment history to the branch manager branch', async () => {
    await service.listAssignments({}, branchManager);

    expect(assignmentFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ branchId: BRANCH_ID }),
      }),
    );
  });

  it('denies an employee from another branch in assignment queries', async () => {
    employeeFindUnique.mockResolvedValue({
      ...employeeRecord,
      branchId: 'branch-2',
    });

    await expect(
      service.listAssignments(
        { employeeId: 'emp-1' },
        branchManager,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('scopes an organization role to the organization', async () => {
    await service.list({}, hrUser);

    const where = shiftFindMany.mock.calls[0][0].where;
    expect(where.organizationId).toBe(ORG_ID);
    expect(where.branchId).toBeUndefined();
  });
});
