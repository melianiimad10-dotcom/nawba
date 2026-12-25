import { ConflictException, NotFoundException } from '@nestjs/common';
import type { PayrollDraft, PayslipSnapshot } from '@nawba/shared';
import type { AttendanceService } from '../attendance/attendance.service';
import type { AuthUser } from '../common/auth';
import type { FileViewRecorder } from '../file-views/file-view-recorder.service';
import type { PrismaService } from '../prisma/prisma.service';
import { PayrollQueryService } from './payroll-query.service';
import { PayrollWorkflowService } from './payroll-workflow.service';

const manager: AuthUser = {
  userId: 'manager',
  organizationId: 'org-1',
  roles: ['accountant'],
};
const input: PayrollDraft = {
  employeeId: 'employee-1',
  month: '2026-11',
  revision: 0,
  base: 6_000_000,
  bonus: 0,
  absence: 0,
  advance: 0,
  premium: 50,
  relief: false,
  workRate: 100,
};
const employee = {
  id: 'employee-1',
  fullName: 'Test',
  employeeNumber: 'T-1',
  employmentType: 'full_time',
  startDate: new Date('2026-11-16'),
  organization: { name: 'Org' },
  overtimeRequests: [{ minutes: 60 }],
  leaveRequests: [],
};

function setup() {
  const db = {
    employee: {
      findFirst: jest.fn().mockResolvedValue(employee),
      findMany: jest.fn().mockResolvedValue([employee]),
    },
    payrollSlip: {
      create: jest.fn().mockResolvedValue({ id: 'slip-1' }),
      findFirst: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    payrollRevision: { findMany: jest.fn().mockResolvedValue([]) },
    user: { findMany: jest.fn().mockResolvedValue([]) },
    overtimeRequest: {
      aggregate: jest.fn().mockResolvedValue({ _sum: { minutes: 60 } }),
    },
  };
  const countPayrollIssues = jest.fn().mockResolvedValue(new Map());
  const record = jest.fn().mockResolvedValue(undefined);
  const prisma = db as unknown as PrismaService;
  return {
    db,
    countPayrollIssues,
    record,
    workflow: new PayrollWorkflowService(prisma),
    queries: new PayrollQueryService(prisma, {
      countPayrollIssues,
    } as unknown as AttendanceService, { record } as unknown as FileViewRecorder),
  };
}

async function draftSnapshot(context: ReturnType<typeof setup>) {
  await context.workflow.saveDraft(input, manager);
  return context.db.payrollSlip.create.mock.calls[0][0].data
    .snapshot as PayslipSnapshot;
}

describe('payroll drafts', () => {
  it('counts the paid days from the stored hiring date', async () => {
    const context = setup();
    expect(await draftSnapshot(context)).toMatchObject({
      rules: 'DZ-2026-monthly-v2',
      rulesConfirmed: true,
      paidDays: 15,
      daysInMonth: 30,
      proratedBase: 3_000_000,
      startDate: '2026-11-16',
    });
    expect(context.db.employee.findFirst.mock.calls[0][0].where).toEqual({
      id: 'employee-1',
      organizationId: 'org-1',
      employmentType: { in: ['full_time', 'part_time'] },
      startDate: { lt: new Date('2026-12-01') },
    });
  });

  it('marks a month whose rules were not reviewed', async () => {
    const context = setup();
    await context.workflow.saveDraft({ ...input, month: '2027-01' }, manager);
    const { data } = context.db.payrollSlip.create.mock.calls[0][0];
    expect(data.snapshot.rulesConfirmed).toBe(false);
  });

  it('refuses a reduced rate for a full-time employee and an illegal base', async () => {
    const { workflow } = setup();
    await expect(
      workflow.saveDraft({ ...input, workRate: 80 }, manager),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      workflow.saveDraft({ ...input, base: 2_000_000 }, manager),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('hides an employee outside the organization or the payable types', async () => {
    const { db, workflow } = setup();
    db.employee.findFirst.mockResolvedValue(null);
    await expect(workflow.saveDraft(input, manager)).rejects.toThrow(
      NotFoundException,
    );
  });
});

describe('payroll approval', () => {
  async function approveWith(facts: object, minutes = 60) {
    const context = setup();
    const snapshot = await draftSnapshot(context);
    context.db.overtimeRequest.aggregate.mockResolvedValue({ _sum: { minutes } });
    context.db.payrollSlip.findFirst.mockResolvedValue({
      employeeId: 'employee-1',
      month: '2026-11',
      snapshot,
      employee: { ...employee, ...facts },
    });
    return context.workflow.approve('slip-1', 1, manager);
  }

  it('approves when nothing changed', async () => {
    await expect(approveWith({})).resolves.toEqual({ approved: true });
  });

  it.each([
    ['employment type', { employmentType: 'part_time' }, 60],
    ['start date', { startDate: new Date('2026-11-10') }, 60],
    ['approved overtime', {}, 90],
  ])('asks for a new draft when the %s changed', async (_, facts, minutes) => {
    await expect(approveWith(facts, minutes)).rejects.toThrow(ConflictException);
  });

  it('still approves a draft saved under the first rules', async () => {
    const { db, workflow } = setup();
    db.payrollSlip.findFirst.mockResolvedValue({
      employeeId: 'employee-1',
      month: '2026-11',
      snapshot: { rules: 'DZ-2026-monthly-v1', base: 6_000_000, minutes: 60 },
      employee: { ...employee, startDate: new Date('2025-01-01') },
    });
    await expect(workflow.approve('slip-1', 1, manager)).resolves.toBeTruthy();
  });
});

describe('payroll reads', () => {
  it('limits a worker to their own issued payslip', async () => {
    const { db, queries } = setup();
    const worker = { ...manager, roles: ['employee'], employeeId: 'employee-9' };
    const view = await queries.month('2027-01', worker);
    expect(view).toMatchObject({ employees: [], rules: { confirmed: false } });
    expect(db.payrollSlip.findMany.mock.calls[0][0].where).toEqual({
      organizationId: 'org-1',
      month: '2027-01',
      employeeId: 'employee-9',
      status: { in: ['approved', 'paid'] },
    });
    expect(db.employee.findMany).not.toHaveBeenCalled();
  });

  it('counts attendance issues from the hiring day', async () => {
    const { queries, countPayrollIssues } = setup();
    const view = await queries.month('2026-11', manager);
    expect(countPayrollIssues).toHaveBeenCalledWith(
      'org-1', ['employee-1'], '2026-11-16', '2026-11-30',
    );
    expect(view.employees[0]).toMatchObject({ paidDays: 15, daysInMonth: 30 });
  });

  it('describes each stored version against the one before it', async () => {
    const context = setup();
    const snapshot = await draftSnapshot(context);
    const row = {
      actorUserId: 'manager',
      createdAt: new Date(),
      status: 'draft',
      slip: { employeeId: 'employee-1' },
    };
    context.db.payrollRevision.findMany.mockResolvedValue([
      { ...row, revision: 1, snapshot },
      { ...row, revision: 2, snapshot: { ...snapshot, bonus: 5 } },
      { ...row, revision: 3, status: 'approved', snapshot: { ...snapshot, bonus: 5 } },
    ]);
    context.db.user.findMany.mockResolvedValue([{ id: 'manager', fullName: 'Amel' }]);
    const versions = await context.queries.revisions(manager, 'slip-1');
    expect(versions.map((version) => version.changes)).toEqual([
      [],
      [{ key: 'bonus', before: 0, after: 5 }],
      [{ key: 'status', before: 'draft', after: 'approved' }],
    ]);
    expect(versions[0].actorName).toBe('Amel');
    expect(context.record).toHaveBeenCalledWith(
      { organizationId: 'org-1', employeeId: 'employee-1', section: 'payroll' },
      manager,
    );
  });

  it('hides the payslips when the opening cannot be recorded', async () => {
    const { db, queries, record } = setup();
    record.mockRejectedValue(new Error('register down'));
    await expect(queries.employeeSlips(manager, 'employee-1')).rejects.toThrow(
      'register down',
    );
    expect(db.payrollSlip.findMany).not.toHaveBeenCalled();
  });

  it('answers 404 for a payslip of another organization', async () => {
    const { queries, record } = setup();
    await expect(
      queries.revisions({ ...manager, organizationId: 'org-2' }, 'slip-1'),
    ).rejects.toThrow(NotFoundException);
    expect(record).not.toHaveBeenCalled();
  });
});
