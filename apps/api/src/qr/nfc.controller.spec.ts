import { ForbiddenException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { nfcScanSchema } from '@nawba/shared';
import { NfcController } from './nfc.controller';
import type { AttendanceService } from '../attendance/attendance.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { AuditService } from '../audit/audit.service';

const digest = 'a'.repeat(64);
const input = { digest, requestId: randomUUID() };
const user = {
  employeeId: 'e',
  branchId: 'b',
  organizationId: 'o',
  userId: 'u',
  roles: ['employee'],
};
function setup() {
  const create = jest.fn();
  const db = {
    employee: {
      findUnique: jest
        .fn()
        .mockResolvedValue({
          id: 'e',
          status: 'active',
          organizationId: 'o',
          branchId: 'b',
        }),
    },
    branchNfc: { findUnique: jest.fn().mockResolvedValue({ digest }) },
    attendanceEvent: {
      findFirst: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      create,
    },
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
  };
  db.$transaction.mockImplementation((fn) => fn(db));
  const attendance = {
    resolveShiftWindow: jest
      .fn()
      .mockResolvedValue({
        date: '2026-12-16',
        start: new Date(),
        end: new Date(),
      }),
    recalculateVerifiedEmployee: jest.fn(),
  };
  const controller = new NfcController(
    db as unknown as PrismaService,
    attendance as unknown as AttendanceService,
    {} as AuditService,
  );
  return { controller, db, attendance, create };
}
describe('Branch NFC', () => {
  it('does not accept an employee ID or an action from the client', () => {
    expect(
      nfcScanSchema.safeParse({
        ...input,
        employeeId: 'other',
        action: 'check_in',
      }).success,
    ).toBe(false);
  });
  it('requires a linked employee', async () => {
    const { controller } = setup();
    await expect(
      controller.scan(input, { ...user, employeeId: undefined }),
    ).rejects.toThrow(ForbiddenException);
  });
  it('rejects an unpaired tag', async () => {
    const { controller, create } = setup();
    expect(
      await controller.scan({ ...input, digest: 'b'.repeat(64) }, user),
    ).toEqual({ result: 'unknown' });
    expect(create).not.toHaveBeenCalled();
  });
  it('does not record attendance outside shifts', async () => {
    const { controller, attendance, create } = setup();
    attendance.resolveShiftWindow.mockResolvedValue(null);
    expect(await controller.scan(input, user)).toEqual({ result: 'off_shift' });
    expect(create).not.toHaveBeenCalled();
  });
  it('ignores duplicate taps', async () => {
    const { controller, db, create } = setup();
    db.attendanceEvent.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'recent' });
    expect(await controller.scan(input, user)).toEqual({ result: 'duplicate' });
    expect(create).not.toHaveBeenCalled();
  });
  it('chooses check-in then check-out from attendance history', async () => {
    const { controller, db } = setup();
    expect(await controller.scan(input, user)).toMatchObject({
      action: 'check_in',
    });
    db.attendanceEvent.findMany.mockResolvedValue([{ type: 'check_in' }]);
    expect(
      await controller.scan({ ...input, requestId: randomUUID() }, user),
    ).toMatchObject({ action: 'check_out' });
  });
});
