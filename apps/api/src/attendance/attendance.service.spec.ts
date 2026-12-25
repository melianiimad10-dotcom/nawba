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
  const leaveFindMany = jest.fn();
  const leaveFindFirst = jest.fn();
  const holidayFindMany = jest.fn();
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
    leaveRequest: { findMany: leaveFindMany, findFirst: leaveFindFirst },
    publicHoliday: { findMany: holidayFindMany },
    attendanceEvent: { findMany: attendanceEventFindMany },
  } as unknown as PrismaService;
  const service = new AttendanceService(prisma);

  function assignWeekdayShift(startHour: number, endHour: number) {
    shiftAssignmentFindFirst.mockResolvedValue({
      shift: {
        startMinute: startHour * 60,
        endMinute: endHour * 60,
        workingDays: [1, 2, 3, 4, 5],
        graceMinutes: 10,
      },
    });
  }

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
    leaveFindMany.mockResolvedValue([]);
    holidayFindMany.mockResolvedValue([]);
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
    await expect(service.listEvents({}, branchManagerWithoutBranch)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects the dashboard for a branch manager without a branch', async () => {
    await expect(service.getDashboard({}, branchManagerWithoutBranch)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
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
        where: expect.objectContaining({ employeeId: { in: ['emp-1'] } }),
      }),
    );
    expect(result.rows).toHaveLength(1);
    expect(result.totalEmployees).toBe(1);
  });

  it('uses the same calendar for reports and payroll, preserving punches on leave days', async () => {
    shiftAssignmentFindMany.mockResolvedValue([
      {
        employeeId: 'emp-1',
        effectiveFrom: new Date('2026-01-01'),
        effectiveTo: null,
        shift: {
          id: 'day',
          workingDays: [1, 2, 3, 4, 5],
          startMinute: 480,
          endMinute: 1020,
          graceMinutes: 0,
        },
      },
    ]);
    leaveFindMany.mockResolvedValue([
      {
        employeeId: 'emp-1',
        startDate: new Date('2026-03-09'),
        endDate: new Date('2026-03-09'),
      },
    ]);
    const day = await service.getDashboard({ date: '2026-03-09' }, employeeUser);
    expect(day.absent).toBe(0);
    expect(day.rows[0].status).toBe('on_leave');
    const issues = await service.countPayrollIssues(
      'org-1',
      ['emp-1'],
      '2026-03-07',
      '2026-03-10',
    );
    expect(issues.get('emp-1')).toBe(1);
    attendanceEventFindMany.mockResolvedValue([
      {
        employeeId: 'emp-1',
        type: 'check_in',
        occurredAt: new Date('2026-03-09T07:00:00Z'),
      },
    ]);
    expect(
      (await service.getDashboard({ date: '2026-03-09' }, employeeUser)).rows[0].status,
    ).toBe('missing_checkout');
  });

  it('does not count a public holiday as an absence, nor as a payroll issue', async () => {
    shiftAssignmentFindMany.mockResolvedValue([
      {
        employeeId: 'emp-1',
        effectiveFrom: new Date('2026-01-01'),
        effectiveTo: null,
        shift: {
          id: 'day',
          workingDays: [1, 2, 3, 4, 5],
          startMinute: 480,
          endMinute: 1020,
          graceMinutes: 0,
        },
      },
    ]);
    const issues = async () =>
      (await service.countPayrollIssues('org-1', ['emp-1'], '2026-03-09', '2026-03-10')).get(
        'emp-1',
      );
    expect(await issues()).toBe(2);
    holidayFindMany.mockResolvedValue([{ date: new Date('2026-03-09') }]);
    expect(await issues()).toBe(1);
    expect(await service.getDashboard({ date: '2026-03-09' }, employeeUser)).toMatchObject({
      absent: 0,
      off: 1,
      rows: [{ status: 'off' }],
    });
    // Someone who came and forgot to check out is still to be verified.
    attendanceEventFindMany.mockResolvedValue([
      { employeeId: 'emp-1', type: 'check_in', occurredAt: new Date('2026-03-09T07:00:00Z') },
    ]);
    expect(await issues()).toBe(2);
  });

  it('excludes future payroll periods and shifts still in progress', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-03-10T09:00:00Z'));
    try {
      shiftAssignmentFindMany.mockResolvedValue([
        {
          employeeId: 'emp-1',
          effectiveFrom: new Date('2026-01-01'),
          effectiveTo: null,
          shift: {
            id: 'night',
            workingDays: [1, 2, 3, 4, 5],
            startMinute: 1320,
            endMinute: 720,
            graceMinutes: 0,
          },
        },
      ]);
      expect(
        (await service.countPayrollIssues('org-1', ['emp-1'], '2026-03-09', '2026-03-31'))
          .size,
      ).toBe(0);
      expect(
        (await service.countPayrollIssues('org-1', ['emp-1'], '2026-04-01', '2026-04-30'))
          .size,
      ).toBe(0);
    } finally {
      jest.useRealTimers();
    }
  });

  it.each([
    // 08:00 to 17:00 in Algiers is 07:00Z to 16:00Z.
    ['06:59', [], 'scheduled'],
    ['07:01', [], 'absent'],
    ['10:00', ['07:00'], 'working'],
    ['16:01', ['07:00'], 'missing_checkout'],
  ])('reads the running day at %s with punches %j as %s', async (time, punches, status) => {
    jest.useFakeTimers().setSystemTime(new Date(`2026-03-10T${time}:00Z`));
    try {
      const shift = {
        id: 'day',
        workingDays: [1, 2, 3, 4, 5],
        startMinute: 480,
        endMinute: 1020,
        graceMinutes: 0,
      };
      const assignment = {
        employeeId: 'emp-1',
        effectiveFrom: new Date('2026-01-01'),
        effectiveTo: null,
        shift,
      };
      shiftAssignmentFindMany.mockResolvedValue([assignment]);
      shiftAssignmentFindFirst.mockResolvedValue(assignment);
      leaveFindFirst.mockResolvedValue(null);
      attendanceEventFindMany.mockResolvedValue(
        punches.map((at) => ({
          id: at,
          employeeId: 'emp-1',
          type: 'check_in',
          source: 'web',
          occurredAt: new Date(`2026-03-10T${at}:00Z`),
        })),
      );
      const dashboard = await service.getDashboard({ date: '2026-03-10' }, employeeUser);
      expect(dashboard.rows[0].status).toBe(status);
      expect(dashboard.absent).toBe(status === 'absent' ? 1 : 0);
      expect(dashboard.missingCheckout).toBe(status === 'missing_checkout' ? 1 : 0);
      expect((await service.getMyToday(employeeUser)).status).toBe(status);
    } finally {
      jest.useRealTimers();
    }
  });

  it.each(['branch_manager', 'hr_manager'])('refuses a punch a %s types for themselves', async (role) => {
    await expect(
      service.createEvent(
        { employeeId: 'emp-1', type: 'check_in' },
        { ...employeeUser, roles: [role, 'employee'] },
      ),
    ).rejects.toThrow('Punch yourself or ask for a correction');
  });

  it('refuses a queued event whose recorded owner differs from the session', async () => {
    await expect(
      service.recordSelfEvent(
        {
          type: 'check_in',
          expectedOwner: { userId: 'user-2', employeeId: 'emp-2', organizationId: 'org-1' },
        },
        employeeUser,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(employeeFindUnique).not.toHaveBeenCalled();
  });

  it('resolves the shift window for a time inside the shift margins', async () => {
    assignWeekdayShift(8, 17);

    const at = zonedDateTimeToUtc('2026-11-09', 10 * 60, 'Africa/Algiers');
    const result = await service.resolveShiftWindow('emp-1', at);

    expect(result?.date).toBe('2026-11-09');
    expect(result?.start.toISOString()).toBe(
      zonedDateTimeToUtc('2026-11-09', 6 * 60, 'Africa/Algiers').toISOString(),
    );
    expect(result?.end.toISOString()).toBe(
      zonedDateTimeToUtc('2026-11-09', 21 * 60, 'Africa/Algiers').toISOString(),
    );
  });

  it('rejects a time outside the assigned shift margins', async () => {
    assignWeekdayShift(8, 17);

    const at = zonedDateTimeToUtc('2026-11-09', 2 * 60 + 32, 'Africa/Algiers');

    await expect(service.resolveShiftWindow('emp-1', at)).resolves.toBeNull();
  });

  it('resolves an overnight shift to its starting date', async () => {
    assignWeekdayShift(22, 6);

    const at = zonedDateTimeToUtc('2026-11-10', 2 * 60 + 32, 'Africa/Algiers');
    const result = await service.resolveShiftWindow('emp-1', at);

    expect(result?.date).toBe('2026-11-09');
  });

  it('rejects a non-working day', async () => {
    assignWeekdayShift(8, 17);

    const saturday = zonedDateTimeToUtc('2026-11-14', 10 * 60, 'Africa/Algiers');

    await expect(service.resolveShiftWindow('emp-1', saturday)).resolves.toBeNull();
  });

  it('rejects a time with no shift assignment', async () => {
    shiftAssignmentFindFirst.mockResolvedValue(null);

    const at = zonedDateTimeToUtc('2026-11-09', 10 * 60, 'Africa/Algiers');

    await expect(service.resolveShiftWindow('emp-1', at)).resolves.toBeNull();
  });
});
