import { ForbiddenException } from '@nestjs/common';
import { InvalidQrTokenError } from './qr-token.service';
import {
  createQrHarness,
  employeeRecord,
  employeeUser,
  TOKEN_ID,
  tokenRecord,
} from './qr.test-helpers';

const harness = createQrHarness();

describe('QrScanService — rejections', () => {
  beforeEach(() => harness.reset());

  it('denies scanning without an employee link', async () => {
    await expect(
      harness.scanService.scan(
        { token: 'signed-token' },
        { ...employeeUser, employeeId: undefined },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('records an invalid token rejection', async () => {
    harness.mocks.verify.mockImplementation(() => {
      throw new InvalidQrTokenError('bad signature');
    });
    const result = await harness.scanService.scan(
      { token: 'signed-token' },
      employeeUser,
    );
    expect(result.result).toBe('invalid_token');
    expect(harness.mocks.qrScanCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          employeeId: 'emp-1',
          result: 'invalid_token',
        }),
      }),
    );
  });

  it('records an expired QR token', async () => {
    harness.mocks.qrTokenFindUnique.mockResolvedValue(
      tokenRecord({ expiresAt: new Date(Date.now() - 1000) }),
    );
    const result = await harness.scanService.scan(
      { token: 'signed-token' },
      employeeUser,
    );
    expect(result.result).toBe('expired');
  });

  it('records a disabled QR code', async () => {
    harness.mocks.qrTokenFindUnique.mockResolvedValue(
      tokenRecord({ qrCode: { id: 'qr-1', status: 'disabled' } }),
    );
    const result = await harness.scanService.scan(
      { token: 'signed-token' },
      employeeUser,
    );
    expect(result.result).toBe('disabled');
  });

  it('records a wrong-branch scan', async () => {
    harness.mocks.employeeFindUnique.mockResolvedValue({
      ...employeeRecord,
      branchId: 'branch-2',
    });
    const result = await harness.scanService.scan(
      { token: 'signed-token' },
      employeeUser,
    );
    expect(result.result).toBe('wrong_branch');
  });

  it('records a replayed token used by another employee', async () => {
    harness.mocks.qrTokenFindUnique.mockResolvedValue(
      tokenRecord({ usedAt: new Date(), usedByEmployeeId: 'emp-2' }),
    );
    const result = await harness.scanService.scan(
      { token: 'signed-token' },
      employeeUser,
    );
    expect(result.result).toBe('replayed');
  });

  it('records a duplicate scan within the debounce window', async () => {
    harness.mocks.qrScanFindFirst.mockResolvedValue({ id: 'recent-scan' });
    const result = await harness.scanService.scan(
      { token: 'signed-token' },
      employeeUser,
    );
    expect(result.result).toBe('duplicate');
  });
});

describe('QrScanService — shifts and acceptance', () => {
  beforeEach(() => harness.reset());

  it('rejects an off-shift scan instead of deriving a check-out', async () => {
    harness.mocks.resolveShiftWindow.mockResolvedValue(null);
    harness.mocks.attendanceEventFindMany.mockResolvedValue([
      { type: 'check_in' },
    ]);
    const result = await harness.scanService.scan(
      { token: 'signed-token' },
      employeeUser,
    );
    expect(result.result).toBe('off_shift');
    expect(harness.mocks.txEventCreate).not.toHaveBeenCalled();
    expect(harness.mocks.qrScanCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ result: 'off_shift', action: null }),
      }),
    );
  });

  it('uses the resolved shift window for next-action state', async () => {
    const start = new Date('2026-11-09T06:00:00.000Z');
    const end = new Date('2026-11-09T21:00:00.000Z');
    harness.mocks.resolveShiftWindow.mockResolvedValue({
      date: '2026-11-09',
      start,
      end,
    });
    harness.mocks.attendanceEventFindMany.mockResolvedValue([
      { type: 'check_in' },
    ]);

    const result = await harness.scanService.scan(
      { token: 'signed-token' },
      employeeUser,
    );
    expect(harness.mocks.attendanceEventFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { employeeId: 'emp-1', occurredAt: { gte: start, lte: end } },
      }),
    );
    expect(harness.mocks.txEventCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: 'check_out' }),
      }),
    );
    expect(result.result).toBe('success');
  });

  it('records an invalid sequence when checked in with an open break', async () => {
    harness.mocks.attendanceEventFindMany.mockResolvedValue([
      { type: 'check_in' },
      { type: 'break_start' },
    ]);
    const result = await harness.scanService.scan(
      { token: 'signed-token' },
      employeeUser,
    );
    expect(result.result).toBe('invalid_sequence');
  });

  it('creates a check-in event for a valid scan', async () => {
    const result = await harness.scanService.scan(
      { token: 'signed-token' },
      employeeUser,
    );
    expect(harness.mocks.txTokenUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: TOKEN_ID, usedAt: null }),
      }),
    );
    expect(harness.mocks.txEventCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          employeeId: 'emp-1',
          type: 'check_in',
          source: 'qr',
        }),
      }),
    );
    expect(harness.mocks.recalculateVerifiedEmployee).toHaveBeenCalledWith(
      'emp-1',
      '2026-11-08',
    );
    expect(result).toMatchObject({
      result: 'success',
      action: 'check_in',
      eventId: 'event-1',
      reconciled: false,
    });
  });
});
