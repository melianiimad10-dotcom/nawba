import { scopedQuery } from '../common/request.test-helpers';
import { ForbiddenException } from '@nestjs/common';
import {
  BRANCH_ID,
  branchManager,
  createCorrectionsHarness,
  employeeRecord,
  employeeUser,
  hrUser,
  ORG_ID,
} from './corrections.test-helpers';

const harness = createCorrectionsHarness();

describe('CorrectionsService — create', () => {
  beforeEach(() => harness.reset());

  it('rejects a correction from an unlinked employee account', async () => {
    await expect(
      harness.service.create(
        {
          type: 'check_in',
          occurredAt: '2026-11-08T08:00:00.000Z',
          reason: 'Forgot to scan at the kiosk',
        },
        { ...employeeUser, employeeId: undefined },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a correction from an inactive employee', async () => {
    harness.mocks.employeeFindUnique.mockResolvedValue({
      ...employeeRecord,
      status: 'terminated',
    });
    await expect(
      harness.service.create(
        {
          type: 'check_in',
          occurredAt: '2026-11-08T08:00:00.000Z',
          reason: 'Forgot to scan at the kiosk',
        },
        employeeUser,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('refuses a correction about the future', async () => {
    await expect(
      harness.service.create(
        {
          type: 'check_in',
          occurredAt: new Date(Date.now() + 3_600_000).toISOString(),
          reason: 'Forgot to scan at the kiosk',
        },
        employeeUser,
      ),
    ).rejects.toThrow('A correction is about the past');
    expect(harness.mocks.adjustmentCreate).not.toHaveBeenCalled();
  });

  it('creates a pending correction, audit row, and manager notifications', async () => {
    const result = await harness.service.create(
      {
        type: 'check_in',
        occurredAt: '2026-11-08T08:00:00.000Z',
        reason: 'Forgot to scan at the kiosk',
      },
      employeeUser,
    );

    expect(result.status).toBe('pending');
    expect(harness.mocks.adjustmentCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          organizationId: ORG_ID,
          branchId: BRANCH_ID,
          employeeId: 'emp-1',
          requestedByUserId: 'user-employee',
        }),
      }),
    );
    expect(harness.mocks.auditRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'attendance.correction.requested',
        entityId: 'adj-1',
      }),
    );
    expect(harness.mocks.notifyRoles).toHaveBeenCalledWith(
      expect.objectContaining({
        roleNames: ['branch_manager', 'hr_manager'],
        kind: 'attendance.correction.requested',
      }),
    );
  });
});

describe('CorrectionsService — list scope', () => {
  beforeEach(() => harness.reset());

  it('scopes the correction list to the employee own records', async () => {
    harness.mocks.adjustmentFindMany.mockResolvedValue([]);
    harness.mocks.adjustmentCount.mockResolvedValue(0);
    await harness.service.list({ page: 1, pageSize: 20 }, employeeUser);
    expect(harness.mocks.adjustmentFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: ORG_ID,
          employeeId: 'emp-1',
        }),
      }),
    );
  });

  it('blocks an employee from listing a coworker corrections', async () => {
    await expect(
      harness.service.list(
        { page: 1, pageSize: 20, employeeId: 'emp-2' },
        employeeUser,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('scopes a branch manager to their branch', async () => {
    harness.mocks.adjustmentFindMany.mockResolvedValue([]);
    harness.mocks.adjustmentCount.mockResolvedValue(0);
    await harness.service.list({ page: 1, pageSize: 20 }, branchManager);
    expect(harness.mocks.adjustmentFindMany).toHaveBeenCalledWith(
      scopedQuery({ branchId: BRANCH_ID }),
    );
  });

  it('denies a branch manager without a branch', async () => {
    await expect(
      harness.service.list(
        { page: 1, pageSize: 20 },
        { ...branchManager, branchId: undefined },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('scopes an organization role to the organization', async () => {
    harness.mocks.adjustmentFindMany.mockResolvedValue([]);
    harness.mocks.adjustmentCount.mockResolvedValue(0);
    await harness.service.list({ page: 1, pageSize: 20 }, hrUser);
    const where = harness.mocks.adjustmentFindMany.mock.calls[0][0].where;
    expect(where.organizationId).toBe(ORG_ID);
    expect(where.branchId).toBeUndefined();
    expect(where.employeeId).toBeUndefined();
  });
});
