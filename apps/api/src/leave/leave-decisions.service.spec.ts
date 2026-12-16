import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  approvedRecord,
  branchManager,
  createLeaveHarness,
  requestRecord,
} from './leave.test-helpers';

const harness = createLeaveHarness();

function decide(decision: 'approved' | 'rejected') {
  return harness.decisionsService.decide('leave-1', { decision }, branchManager);
}

describe('LeaveDecisionsService — validation', () => {
  beforeEach(() => harness.reset());

  it('denies a manager deciding another branch request', async () => {
    harness.mocks.leaveRequestFindUnique.mockResolvedValue({
      ...requestRecord,
      branchId: 'branch-2',
    });
    await expect(decide('approved')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a decision on a non-pending request', async () => {
    harness.mocks.leaveRequestFindUnique.mockResolvedValue(approvedRecord);
    await expect(decide('rejected')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects approval when the balance is no longer sufficient', async () => {
    harness.mocks.leaveRequestFindUnique.mockResolvedValue(requestRecord);
    harness.mocks.balanceFindUnique.mockResolvedValue({
      id: 'bal-1',
      entitledDays: 4,
      usedDays: 2,
    });
    await expect(decide('approved')).rejects.toBeInstanceOf(BadRequestException);
    expect(harness.mocks.transaction).not.toHaveBeenCalled();
  });
});

describe('LeaveDecisionsService — atomic approval', () => {
  beforeEach(() => harness.reset());

  it('approves a request and increments the used balance transactionally', async () => {
    harness.mocks.leaveRequestFindUnique
      .mockResolvedValueOnce(requestRecord)
      .mockResolvedValueOnce(approvedRecord);

    const result = await harness.decisionsService.decide(
      'leave-1',
      { decision: 'approved', note: 'Approved' },
      branchManager,
    );

    expect(harness.mocks.txRequestUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'approved' }),
      }),
    );
    expect(harness.mocks.txBalanceUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ data: { usedDays: { increment: 3 } } }),
    );
    expect(harness.mocks.txAuditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'leave.approved' }),
      }),
    );
    expect(harness.mocks.notifyUser).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'leave.approved' }),
    );
    expect(result.status).toBe('approved');
  });

  it('keeps the balance intact when another decision already claimed the request', async () => {
    harness.mocks.leaveRequestFindUnique.mockResolvedValue(requestRecord);
    harness.mocks.txRequestUpdate.mockResolvedValueOnce({ count: 0 });
    await expect(decide('approved')).rejects.toThrow('not pending');
    expect(harness.mocks.txRequestUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'leave-1', status: 'pending' } }),
    );
    expect(harness.mocks.txBalanceUpdate).not.toHaveBeenCalled();
    expect(harness.mocks.txAuditCreate).not.toHaveBeenCalled();
    expect(harness.mocks.notifyUser).not.toHaveBeenCalled();
  });

  it('aborts approval if the remaining days changed before the debit', async () => {
    harness.mocks.leaveRequestFindUnique.mockResolvedValue(requestRecord);
    harness.mocks.txBalanceUpdate.mockResolvedValueOnce({ count: 0 });
    await expect(decide('approved')).rejects.toThrow('balance');
    expect(harness.mocks.txBalanceUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'bal-1', entitledDays: 30, usedDays: { lte: 27 } },
      }),
    );
    expect(harness.mocks.txAuditCreate).not.toHaveBeenCalled();
  });
});
