import { ForbiddenException } from '@nestjs/common';
import type { AuthUser } from '../common/auth/auth-user';
import type { PrismaService } from '../prisma/prisma.service';
import { AttendanceService } from './attendance.service';
import { zonedDateTimeToUtc } from './attendance.time';

const employeeUser: AuthUser = {
  userId: 'user-1',
  organizationId: 'org-1',
  branchId: 'branch-1',
  employeeId: 'emp-1',
  roles: ['employee'],
};

const branchManagerWithoutBranch: AuthUser = {
  userId: 'user-3',
  organizationId: 'org-1',
  roles: ['branch_manager'],
};

describe('AttendanceService self-scope', () => {
  const organizationFindUnique = jest.fn();
  const employeeFindMany = jest.fn();
  const employeeFindUnique = jest.fn();
  const shiftAssignmentFindMany = jest.fn();
  const shiftAssignmentFindFirst = jest.fn();
  const attendanceEventFindMany = jest.fn();
  const prisma = {
    organization: { findUnique: organizationFindUnique },
    employee: {
      findMany: employeeFindMany,
      findUnique: employeeFindUnique,
    },
    shiftAssignment: {
      findMany: shiftAssignmentFindMany,
      findFirst: shiftAssignmentFindFirst,
    },
    attendanceEvent: { findMany: attendanceEventFindMany },
  } as unknown as PrismaService;
  const service = new AttendanceService(prisma);

  beforeEach(() => {
    jest.clearAllMocks();
    organizationFindUnique.mockResolvedValue({
      timezone: 'Africa/Algiers',
    });
    employeeFindMany.mockResolvedValue([
      {
        id: 'emp-1',
        organizationId: 'org-1',
        branchId: 'branch-1',
        fullName: 'Employee One',
        employeeNumber: 'E-001',
        branch: { id: 'branch-1', name: 'Main' },
      },
    ]);
    employeeFindUnique.mockResolvedValue({
      id: 'emp-1',
      organizationId: 'org-1',
      branchId: 'branch-1',
      fullName: 'Employee One',
      employeeNumber: 'E-001',
      status: 'active',
      branch: { id: 'branch-1', name: 'Main' },
    });
    shiftAssignmentFindMany.mockResolvedValue([]);
    shiftAssignmentFindFirst.mockResolvedValue(null);
    attendanceEventFindMany.mockResolvedValue([]);
  });

  it('rejects a coworker employeeId in listEvents', async () => {
    await expect(
      service.listEvents({ employeeId: 'emp-2' }, employeeUser),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects attendance listing for a branch manager without a branch', async () => {
    await expect(
      service.listEvents({}, branchManagerWithoutBranch),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects the dashboard for a branch manager without a branch', async () => {
    await expect(
      service.getDashboard({}, branchManagerWithoutBranch),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('scopes listEvents to the current employee', async () => {
    await service.listEvents({}, employeeUser);

    expect(attendanceEventFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ employeeId: 'emp-1' }),
      }),
    );
  });

  it('scopes the dashboard to the current employee only', async () => {
    const result = await service.getDashboard({}, employeeUser);

    expect(employeeFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'emp-1' } }),
    );
    expect(attendanceEventFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ employeeId: 'emp-1' }),
      }),
    );
    expect(result.rows).toHaveLength(1);
    expect(result.totalEmployees).toBe(1);
  });

  it('resolves the shift window for a time inside the shift margins', async () => {
    shiftAssignmentFindFirst.mockResolvedValue({
      shift: {
        startMinute: 8 * 60,
        endMinute: 17 * 60,
        workingDays: [1, 2, 3, 4, 5],
        graceMinutes: 10,
      },
    });

    const at = zonedDateTimeToUtc(
      '2026-11-09',
      10 * 60,
      'Africa/Algiers',
    );
    const result = await service.resolveShiftWindow('emp-1', at);

    expect(result?.date).toBe('2026-11-09');
    expect(result?.start.toISOString()).toBe(
      zonedDateTimeToUtc(
        '2026-11-09',
        6 * 60,
        'Africa/Algiers',
      ).toISOString(),
    );
    expect(result?.end.toISOString()).toBe(
      zonedDateTimeToUtc(
        '2026-11-09',
        21 * 60,
        'Africa/Algiers',
      ).toISOString(),
    );
  });

  it('rejects a time outside the assigned shift margins', async () => {
    shiftAssignmentFindFirst.mockResolvedValue({
      shift: {
        startMinute: 8 * 60,
        endMinute: 17 * 60,
        workingDays: [1, 2, 3, 4, 5],
        graceMinutes: 10,
      },
    });

    const at = zonedDateTimeToUtc(
      '2026-11-09',
      2 * 60 + 32,
      'Africa/Algiers',
    );

    await expect(
      service.resolveShiftWindow('emp-1', at),
    ).resolves.toBeNull();
  });

  it('resolves an overnight shift to its starting date', async () => {
    shiftAssignmentFindFirst.mockResolvedValue({
      shift: {
        startMinute: 22 * 60,
        endMinute: 6 * 60,
        workingDays: [1, 2, 3, 4, 5],
        graceMinutes: 10,
      },
    });

    const at = zonedDateTimeToUtc(
      '2026-11-10',
      2 * 60 + 32,
      'Africa/Algiers',
    );
    const result = await service.resolveShiftWindow('emp-1', at);

    expect(result?.date).toBe('2026-11-09');
  });

  it('rejects a non-working day', async () => {
    shiftAssignmentFindFirst.mockResolvedValue({
      shift: {
        startMinute: 8 * 60,
        endMinute: 17 * 60,
        workingDays: [1, 2, 3, 4, 5],
        graceMinutes: 10,
      },
    });

    const saturday = zonedDateTimeToUtc(
      '2026-11-14',
      10 * 60,
      'Africa/Algiers',
    );

    await expect(
      service.resolveShiftWindow('emp-1', saturday),
    ).resolves.toBeNull();
  });

  it('rejects a time with no shift assignment', async () => {
    shiftAssignmentFindFirst.mockResolvedValue(null);

    const at = zonedDateTimeToUtc(
      '2026-11-09',
      10 * 60,
      'Africa/Algiers',
    );

    await expect(
      service.resolveShiftWindow('emp-1', at),
    ).resolves.toBeNull();
  });
});
