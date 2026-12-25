import { randomUUID } from 'node:crypto';
import type { AuthUser } from '../common/auth';
import type { PrismaService } from '../prisma/prisma.service';
import {
  buildLedgerPayload,
  ledgerEntryHash,
  type LedgerEvent,
} from './ledger.format';
import { checkReceipt } from './ledger.receipts';
import { LedgerService } from './ledger.service';
import {
  ledgerEvent,
  ledgerRow,
  testSigner,
  type TestRow,
} from './ledger.test-helpers';

const signer = testSigner();
const event = ledgerEvent();
const row = ledgerRow(event);
const receipt = signer.receipt(row);
const late = { ...event, occurredAt: new Date('2026-12-20T07:45:00.000Z') };
const lateChange = {
  field: 'occurredAt',
  recorded: '2026-12-20T07:02:03.045Z',
  current: '2026-12-20T07:45:00.000Z',
};

function actor(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    userId: randomUUID(),
    organizationId: event.organizationId,
    employeeId: event.employeeId,
    roles: ['employee'],
    ...overrides,
  };
}

function database(entry: TestRow | null, live: LedgerEvent | null) {
  const findEntry = jest.fn().mockResolvedValue(entry);
  const prisma = {
    attendanceLedger: {
      findFirst: findEntry,
      findMany: jest.fn().mockResolvedValue(entry ? [entry] : []),
      count: jest.fn().mockResolvedValue(entry ? 1 : 0),
    },
    attendanceEvent: {
      findFirst: jest.fn().mockResolvedValue(live),
      findMany: jest.fn().mockResolvedValue(live ? [live] : []),
    },
  } as unknown as PrismaService;
  return { prisma, findEntry };
}

const check = (
  entry: TestRow | null,
  live: LedgerEvent | null,
  candidate = receipt,
  user = actor(),
) => checkReceipt(database(entry, live).prisma, signer, candidate, user);

describe('checkReceipt', () => {
  it('accepts an untouched record', async () => {
    await expect(check(row, event)).resolves.toEqual({
      status: 'valid',
      changes: [],
    });
  });

  it('exposes server data changed after the receipt was issued', async () => {
    await expect(check(row, late)).resolves.toEqual({
      status: 'event_changed',
      changes: [lateChange],
    });
    await expect(check(row, null)).resolves.toMatchObject({
      status: 'event_deleted',
    });
    await expect(check(null, event)).resolves.toMatchObject({
      status: 'entry_missing',
    });
  });

  it('exposes a chain recomputed consistently by an attacker', async () => {
    await expect(check(ledgerRow(late), late)).resolves.toEqual({
      status: 'entry_changed',
      changes: [lateChange],
    });
  });

  it('exposes a rewritten past even when this event is unchanged', async () => {
    await expect(
      check(ledgerRow(event, 1, 'e'.repeat(64)), event),
    ).resolves.toEqual({ status: 'entry_changed', changes: [] });
  });

  it('rejects an edited receipt before reading any data', async () => {
    const { prisma, findEntry } = database(row, event);
    const edited = { ...receipt, payload: buildLedgerPayload(late, 1) };
    await expect(
      checkReceipt(prisma, signer, edited, actor()),
    ).resolves.toMatchObject({ status: 'bad_hash' });

    const rehashed = {
      ...edited,
      hash: ledgerEntryHash(edited.prevHash, edited.payload),
    };
    await expect(
      checkReceipt(prisma, signer, rehashed, actor()),
    ).resolves.toMatchObject({ status: 'bad_signature' });
    expect(findEntry).not.toHaveBeenCalled();
  });

  it('does not trust the key embedded in a self-signed receipt', async () => {
    const forged = testSigner().receipt(ledgerRow(late));
    await expect(check(row, event, forged)).resolves.toMatchObject({
      status: 'unknown_key',
    });
  });

  it.each<[string, Partial<AuthUser>]>([
    [
      'another organization',
      { organizationId: randomUUID(), roles: ['super_admin'] },
    ],
    ['a coworker', { employeeId: randomUUID() }],
    ['an unlinked account', { employeeId: undefined }],
    [
      'a manager of another branch',
      {
        employeeId: undefined,
        branchId: randomUUID(),
        roles: ['branch_manager'],
      },
    ],
  ])('reveals nothing to %s', async (_name, overrides) => {
    const { prisma, findEntry } = database(row, late);
    await expect(
      checkReceipt(prisma, signer, receipt, actor(overrides)),
    ).resolves.toEqual({ status: 'entry_missing', changes: [] });
    expect(findEntry).not.toHaveBeenCalled();
  });

  it('lets the manager of the branch check a receipt', async () => {
    const manager = actor({
      employeeId: undefined,
      branchId: event.branchId,
      roles: ['branch_manager'],
    });
    await expect(check(row, event, receipt, manager)).resolves.toMatchObject({
      status: 'valid',
    });
  });
});

describe('LedgerService.mine', () => {
  const mine = (entry: TestRow, live: LedgerEvent | null, user = actor()) =>
    new LedgerService(database(entry, live).prisma, signer).mine(user, 1);

  it('shows the recorded time and warns about a later change', async () => {
    const { items } = await mine(row, late);
    expect(items[0]).toMatchObject({
      occurredAt: '2026-12-20T07:02:03.045Z',
      check: { status: 'event_changed', changes: [lateChange] },
      receipt,
    });
  });

  it('does not sign an entry that was altered', async () => {
    const altered = { ...row, payload: buildLedgerPayload(late, 1) };
    const { items } = await mine(altered, late);
    expect(items[0]).toMatchObject({
      check: { status: 'entry_changed' },
      receipt: null,
    });
  });

  it('is empty for an account without an employee', async () => {
    const page = await mine(row, event, actor({ employeeId: undefined }));
    expect(page).toMatchObject({ items: [], total: 0 });
  });
});
