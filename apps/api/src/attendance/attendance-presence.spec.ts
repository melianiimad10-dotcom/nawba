import { ForbiddenException } from '@nestjs/common';
import { presenceQuerySchema, type AttendanceEventType } from '@nawba/shared';
import type { AuthUser } from '../common/auth/auth-user';
import type { PrismaService } from '../prisma/prisma.service';
import { buildPresenceTimeline, MAX_PRESENCE_EMPLOYEES } from './attendance-presence';

const manager: AuthUser = {
  userId: 'u-1',
  organizationId: 'org-1',
  branchId: 'b-1',
  roles: ['branch_manager'],
};
const worker: AuthUser = { ...manager, employeeId: 'e-1', roles: ['employee'] };
const DAY = '2026-12-22';

const shift = (startMinute: number, endMinute: number) => ({
  employeeId: 'e-1',
  effectiveFrom: new Date('2026-01-01'),
  effectiveTo: null,
  shift: {
    startMinute,
    endMinute,
    graceMinutes: 10,
    workingDays: [1, 2, 3, 4, 5, 6, 7],
  },
});
const punch = (type: AttendanceEventType, at: string) => ({
  id: `${type}@${at}`,
  employeeId: 'e-1',
  type,
  source: 'qr',
  occurredAt: new Date(at),
});
const person = (id: string) => ({
  id,
  fullName: `Test ${id}`,
  employeeNumber: id,
  branch: { id: 'b-1', name: 'Main' },
});

function database(data: {
  shifts?: object[];
  leaves?: object[];
  holidays?: { date: Date }[];
  events?: ReturnType<typeof punch>[];
  people?: object[];
  timezone?: string;
}) {
  const newestFirst = [...(data.events ?? [])].sort(
    (a, b) => b.occurredAt.getTime() - a.occurredAt.getTime(),
  );
  const mock = {
    organization: {
      findUnique: jest.fn().mockResolvedValue({ timezone: data.timezone ?? 'Africa/Algiers' }),
    },
    branch: {
      findUnique: jest.fn().mockResolvedValue({ id: 'b-2', organizationId: 'org-1' }),
    },
    employee: { findMany: jest.fn().mockResolvedValue(data.people ?? [person('e-1')]) },
    shiftAssignment: { findMany: jest.fn().mockResolvedValue(data.shifts ?? []) },
    leaveRequest: { findMany: jest.fn().mockResolvedValue(data.leaves ?? []) },
    attendanceEvent: { findMany: jest.fn().mockResolvedValue(newestFirst) },
    publicHoliday: { findMany: jest.fn().mockResolvedValue(data.holidays ?? []) },
  };
  return { mock, prisma: mock as unknown as PrismaService };
}

async function rowOf(data: Parameters<typeof database>[0]) {
  const view = await buildPresenceTimeline(database(data).prisma, { date: DAY }, manager);
  return { view, row: view.rows[0] };
}

describe('buildPresenceTimeline', () => {
  it('returns the planned window and the events in order, with their source', async () => {
    const { view, row } = await rowOf({
      shifts: [shift(8 * 60, 17 * 60)],
      events: [punch('check_in', `${DAY}T07:25:00Z`), punch('check_out', `${DAY}T15:00:00Z`)],
    });
    expect(view.dayStart).toBe('2026-12-21T23:00:00.000Z');
    expect(row.shifts).toEqual([
      expect.objectContaining({
        start: `${DAY}T07:00:00.000Z`,
        end: `${DAY}T16:00:00.000Z`,
        lateMinutes: 15,
        earlyLeaveMinutes: 60,
        status: 'late',
      }),
    ]);
    expect(row.events.map(({ type, source }) => [type, source])).toEqual([
      ['check_in', 'qr'],
      ['check_out', 'qr'],
    ]);
  });

  it('keeps last night’s shift when it runs into the day', async () => {
    const { row } = await rowOf({
      shifts: [shift(22 * 60, 6 * 60)],
      events: [
        punch('check_in', '2026-12-21T20:58:00Z'),
        punch('check_out', `${DAY}T05:02:00Z`),
      ],
    });
    expect(row.shifts.map(({ date, status }) => [date, status])).toEqual([
      ['2026-12-21', 'present'],
      [DAY, 'absent'],
    ]);
    expect(row.events).toHaveLength(2);
  });

  it('leaves out yesterday’s day shift and its events', async () => {
    const { row } = await rowOf({
      shifts: [shift(8 * 60, 17 * 60)],
      events: [
        punch('check_in', '2026-12-21T07:00:00Z'),
        punch('check_out', '2026-12-21T16:00:00Z'),
        punch('check_in', '2026-12-23T07:00:00Z'),
      ],
    });
    expect(row.shifts.map(({ date }) => date)).toEqual([DAY]);
    expect(row.events).toEqual([]);
  });

  it('attaches a check-out after midnight to the evening shift before it', async () => {
    const { row } = await rowOf({
      shifts: [shift(14 * 60, 23 * 60)],
      events: [
        punch('check_in', '2026-12-21T13:00:00Z'),
        punch('check_out', '2026-12-21T23:20:00Z'),
      ],
    });
    expect(row.shifts[0]).toMatchObject({ date: '2026-12-21', status: 'present' });
    expect(row.events).toHaveLength(2);
  });

  it('labels leave and rest days', async () => {
    const leaves = [
      { employeeId: 'e-1', startDate: new Date(DAY), endDate: new Date(DAY) },
    ];
    const { row } = await rowOf({ shifts: [shift(480, 1020)], leaves });
    expect(row).toMatchObject({ onLeave: true, shifts: [{ status: 'on_leave' }] });
    expect((await rowOf({})).row).toMatchObject({ onLeave: false, shifts: [] });
  });

  it('gives a day off on a public holiday, except to those who came', async () => {
    const holidays = [{ date: new Date(DAY) }];
    const shifts = [shift(480, 1020)];
    const leaves = [{ employeeId: 'e-1', startDate: new Date(DAY), endDate: new Date(DAY) }];
    for (const more of [{}, { leaves }]) {
      const { row } = await rowOf({ shifts, holidays, ...more });
      expect(row.shifts).toEqual([expect.objectContaining({ status: 'off', lateMinutes: 0 })]);
    }
    const { row } = await rowOf({
      shifts,
      holidays,
      events: [punch('check_in', `${DAY}T07:25:00Z`), punch('check_out', `${DAY}T16:00:00Z`)],
    });
    expect(row.shifts[0]).toMatchObject({ status: 'late', lateMinutes: 15 });
  });

  it('decides a night by the day it starts', async () => {
    const nights = { shifts: [shift(22 * 60, 6 * 60)] };
    const statuses = async (holiday: string) =>
      (await rowOf({ ...nights, holidays: [{ date: new Date(holiday) }] })).row.shifts.map(
        ({ status }) => status,
      );
    expect(await statuses('2026-12-21')).toEqual(['off', 'absent']);
    expect(await statuses(DAY)).toEqual(['absent', 'off']);
  });

  it('gives a day of 23 hours when the clocks go forward', async () => {
    const { prisma } = database({ timezone: 'Europe/Paris' });
    const view = await buildPresenceTimeline(prisma, { date: '2026-03-29' }, manager);
    expect(Date.parse(view.dayEnd) - Date.parse(view.dayStart)).toBe(23 * 3_600_000);
  });

  it('reads each table once for a large team and says when it is cut', async () => {
    const people = Array.from({ length: MAX_PRESENCE_EMPLOYEES + 1 }, (_, i) => person(`e-${i}`));
    const { mock, prisma } = database({ people });
    const view = await buildPresenceTimeline(prisma, { date: DAY }, manager);
    expect(view.truncated).toBe(true);
    expect(view.rows).toHaveLength(MAX_PRESENCE_EMPLOYEES);
    for (const table of [mock.employee, mock.shiftAssignment, mock.leaveRequest, mock.attendanceEvent])
      expect(table.findMany).toHaveBeenCalledTimes(1);
  });
});

describe('presence scope', () => {
  it('limits a branch manager to the branch, in every query', async () => {
    const { mock, prisma } = database({});
    await buildPresenceTimeline(prisma, {}, manager);
    const branch = { organizationId: 'org-1', branchId: 'b-1' };
    expect(mock.employee.findMany.mock.calls[0][0].where).toEqual(branch);
    expect(mock.attendanceEvent.findMany.mock.calls[0][0].where).toMatchObject(branch);
  });

  it('refuses another branch, and an employee who filters by branch', async () => {
    const { prisma } = database({});
    for (const user of [manager, worker])
      await expect(
        buildPresenceTimeline(prisma, { branchId: 'b-2' }, user),
      ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('shows an employee their own row only', async () => {
    const { mock, prisma } = database({});
    await buildPresenceTimeline(prisma, {}, worker);
    expect(mock.employee.findMany.mock.calls[0][0].where).toEqual({
      organizationId: 'org-1',
      id: 'e-1',
    });
  });

  it('refuses a day that does not exist', () => {
    expect(presenceQuerySchema.safeParse({ date: '2026-02-30' }).success).toBe(false);
    expect(presenceQuerySchema.safeParse({ date: '2028-02-29' }).success).toBe(true);
  });
});
