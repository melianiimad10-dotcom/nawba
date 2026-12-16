import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  adjustmentRecord,
  approvedRecord,
  branchManager,
  createCorrectionsHarness,
  otherBranchManager,
  rejectedRecord,
} from './corrections.test-helpers';

const harness = createCorrectionsHarness();

describe('CorrectionsService — decide validation', () => {
  beforeEach(() => harness.reset());

  it('returns 404 for an unknown correction', async () => {
    harness.mocks.adjustmentFindUnique.mockResolvedValue(null);
    await expect(
      harness.service.decide(
        'adj-missing',
        { decision: 'approved' },
        branchManager,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('denies a manager from another branch', async () => {
    harness.mocks.adjustmentFindUnique.mockResolvedValue(adjustmentRecord);
    await expect(
      harness.service.decide(
        'adj-1',
        { decision: 'approved' },
        otherBranchManager,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a decision on a non-pending request', async () => {
    harness.mocks.adjustmentFindUnique.mockResolvedValue(approvedRecord);
    await expect(
      harness.service.decide('adj-1', { decision: 'rejected' }, branchManager),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('CorrectionsService — decide execution', () => {
  beforeEach(() => harness.reset());

  it('approves a correction by creating a manual event and recalculating', async () => {
    harness.mocks.adjustmentFindUnique
      .mockResolvedValueOnce(adjustmentRecord)
      .mockResolvedValueOnce(approvedRecord);

    const result = await harness.service.decide(
      'adj-1',
      { decision: 'approved', note: 'Approved' },
      branchManager,
    );

    expect(harness.mocks.transaction).toHaveBeenCalledTimes(1);
    expect(harness.mocks.txEventCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'check_in',
          source: 'manual',
          employeeId: 'emp-1',
          occurredAt: adjustmentRecord.occurredAt,
          createdByUserId: 'user-manager',
        }),
      }),
    );
    expect(harness.mocks.txAdjustmentUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'approved' }),
      }),
    );
    expect(harness.mocks.txAuditCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'attendance.correction.approved',
        }),
      }),
    );
    expect(harness.mocks.recalculate).toHaveBeenCalledWith(
      { employeeId: 'emp-1', date: '2026-11-08' },
      branchManager,
    );
    expect(harness.mocks.notifyUser).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'attendance.correction.approved' }),
    );
    expect(result.status).toBe('approved');
  });

  it('rejects a correction without creating an attendance event', async () => {
    harness.mocks.adjustmentFindUnique
      .mockResolvedValueOnce(adjustmentRecord)
      .mockResolvedValueOnce(rejectedRecord);

    const result = await harness.service.decide(
      'adj-1',
      { decision: 'rejected', note: 'Not accepted' },
      branchManager,
    );

    expect(harness.mocks.txEventCreate).not.toHaveBeenCalled();
    expect(harness.mocks.recalculate).not.toHaveBeenCalled();
    expect(harness.mocks.txAdjustmentUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'rejected' }),
      }),
    );
    expect(harness.mocks.notifyUser).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'attendance.correction.rejected' }),
    );
    expect(result.status).toBe('rejected');
  });

  it('maps a duplicate event conflict to a bad request', async () => {
    harness.mocks.adjustmentFindUnique.mockResolvedValue(adjustmentRecord);
    harness.mocks.transaction.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicate', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await expect(
      harness.service.decide('adj-1', { decision: 'approved' }, branchManager),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
