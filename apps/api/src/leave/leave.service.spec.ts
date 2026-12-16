import { scopedQuery } from '../common/request.test-helpers';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  BRANCH_ID,
  branchManager,
  createInput,
  createLeaveHarness,
  employeeRecord,
  employeeUser,
  hrUser,
  leaveType,
  ORG_ID,
} from './leave.test-helpers';

const harness = createLeaveHarness();

describe('LeaveService — createRequest', () => {
  beforeEach(() => harness.reset());

  it('rejects a request without an employee link', async () => {
    await expect(
      harness.service.createRequest(createInput, {
        ...employeeUser,
        employeeId: undefined,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a leave type from another organization', async () => {
    harness.mocks.leaveTypeFindUnique.mockResolvedValue({
      ...leaveType,
      organizationId: 'org-2',
    });
    await expect(
      harness.service.createRequest(createInput, employeeUser),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects an overlapping leave request', async () => {
    harness.mocks.leaveRequestFindFirst.mockResolvedValue({
      id: 'leave-existing',
    });
    await expect(
      harness.service.createRequest(createInput, employeeUser),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a request that exceeds the remaining balance', async () => {
    harness.mocks.balanceFindUnique.mockResolvedValue({
      id: 'bal-1',
      entitledDays: 4,
      usedDays: 2,
    });
    await expect(
      harness.service.createRequest(createInput, employeeUser),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('creates a balance row when the employee has none', async () => {
    harness.mocks.balanceFindUnique.mockResolvedValue(null);
    const result = await harness.service.createRequest(
      createInput,
      employeeUser,
    );

    expect(harness.mocks.balanceCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          employeeId: 'emp-1',
          leaveTypeId: 'type-1',
          year: 2026,
          entitledDays: 30,
        }),
      }),
    );
    expect(result.days).toBe(3);
    expect(harness.mocks.auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'leave.requested' }),
    );
    expect(harness.mocks.notifyRoles).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'leave.requested' }),
    );
  });
});

describe('LeaveService — listRequests', () => {
  beforeEach(() => harness.reset());

  it('scopes the request list to the employee own records', async () => {
    harness.mocks.leaveRequestFindMany.mockResolvedValue([]);
    harness.mocks.leaveRequestCount.mockResolvedValue(0);
    await harness.service.listRequests({ page: 1, pageSize: 20 }, employeeUser);
    expect(harness.mocks.leaveRequestFindMany).toHaveBeenCalledWith(
      scopedQuery({ employeeId: 'emp-1' }),
    );
  });

  it('blocks an employee from listing a coworker requests', async () => {
    await expect(
      harness.service.listRequests(
        { page: 1, pageSize: 20, employeeId: 'emp-2' },
        employeeUser,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('scopes a branch manager request list to their branch', async () => {
    harness.mocks.leaveRequestFindMany.mockResolvedValue([]);
    harness.mocks.leaveRequestCount.mockResolvedValue(0);
    await harness.service.listRequests(
      { page: 1, pageSize: 20 },
      branchManager,
    );
    expect(harness.mocks.leaveRequestFindMany).toHaveBeenCalledWith(
      scopedQuery({ branchId: BRANCH_ID }),
    );
  });

  it('denies a branch manager without a branch', async () => {
    await expect(
      harness.service.listRequests(
        { page: 1, pageSize: 20 },
        { ...branchManager, branchId: undefined },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('LeaveService — balances', () => {
  beforeEach(() => harness.reset());

  it('returns balances for the employee own records only', async () => {
    harness.mocks.balanceFindMany.mockResolvedValue([
      {
        id: 'bal-1',
        leaveTypeId: 'type-1',
        year: 2026,
        entitledDays: 30,
        usedDays: 5,
        leaveType: { name: 'Annual leave' },
      },
    ]);
    const result = await harness.service.balances(employeeUser);
    expect(result).toEqual([
      {
        id: 'bal-1',
        leaveTypeId: 'type-1',
        leaveTypeName: 'Annual leave',
        year: 2026,
        entitledDays: 30,
        usedDays: 5,
        remainingDays: 25,
      },
    ]);
    expect(harness.mocks.balanceFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ employeeId: { in: ['emp-1'] } }),
      }),
    );
  });

  it('blocks an employee from reading a coworker balances', async () => {
    await expect(
      harness.service.balances(employeeUser, 'emp-2'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('blocks a branch manager from reading another branch balances', async () => {
    harness.mocks.employeeFindUnique.mockResolvedValue({
      ...employeeRecord,
      branchId: 'branch-2',
    });
    await expect(
      harness.service.balances(branchManager, 'emp-2'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('returns 404 for an employee outside the organization', async () => {
    harness.mocks.employeeFindUnique.mockResolvedValue({
      ...employeeRecord,
      organizationId: 'org-2',
    });
    await expect(
      harness.service.balances(hrUser, 'emp-2'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
