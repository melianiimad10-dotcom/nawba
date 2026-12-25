import type { ReceiptCheck, LedgerReceipt } from '@nawba/shared';
import { resolveAccessScope } from '../common/auth/access';
import type { AuthUser } from '../common/auth';
import type { PrismaService } from '../prisma/prisma.service';
import {
  buildLedgerPayload,
  diffLedgerPayloads,
  isLedgerRowIntact,
  ledgerEntryHash,
  parseLedgerPayload,
  type LedgerEvent,
  type LedgerPayload,
  type LedgerRow,
} from './ledger.format';
import type { LedgerSigner } from './ledger.signer';

function result(
  status: ReceiptCheck['status'],
  changes: ReceiptCheck['changes'] = [],
): ReceiptCheck {
  return { status, changes };
}

/** State of an entry held by the server compared with its live event. */
export function checkLiveEntry(
  row: LedgerRow,
  event: LedgerEvent | null | undefined,
): ReceiptCheck {
  const changes = event
    ? diffLedgerPayloads(row.payload, buildLedgerPayload(event, row.seq))
    : [];
  if (!isLedgerRowIntact(row)) return result('entry_changed', changes);
  if (!event) return result('event_deleted');
  return changes.length > 0
    ? result('event_changed', changes)
    : result('valid');
}

/**
 * Compare a receipt we did sign with what the database says today. The
 * receipt is the reference: the entry may have been rewritten since.
 */
export function compareReceipt(
  receipt: LedgerReceipt,
  row: LedgerRow | null,
  event: LedgerEvent | null,
): ReceiptCheck {
  if (!row) return result('entry_missing');
  const sameEntry =
    row.hash === receipt.hash &&
    row.prevHash === receipt.prevHash &&
    row.payload === receipt.payload;
  if (sameEntry) return checkLiveEntry(row, event);

  const live = event ? buildLedgerPayload(event, row.seq) : row.payload;
  const changes = diffLedgerPayloads(receipt.payload, live);
  return result(
    'entry_changed',
    changes.length > 0
      ? changes
      : diffLedgerPayloads(receipt.payload, row.payload),
  );
}

/** Tell whether the caller may learn the current state behind a receipt. */
function canSeeEntry(user: AuthUser, payload: LedgerPayload): boolean {
  if (payload.organizationId !== user.organizationId) return false;
  if (user.employeeId && payload.employeeId === user.employeeId) return true;
  const scope = resolveAccessScope(user);
  if (scope === 'self') return false;
  return scope !== 'branch' || payload.branchId === user.branchId;
}

/**
 * Check a receipt in an order that never trusts it early: content hash, then
 * our key, then our signature. Only a receipt we issued reaches the database.
 */
export async function checkReceipt(
  prisma: PrismaService,
  signer: LedgerSigner,
  receipt: LedgerReceipt,
  user: AuthUser,
): Promise<ReceiptCheck> {
  const payload = parseLedgerPayload(receipt.payload);
  if (
    !payload ||
    receipt.hash !== ledgerEntryHash(receipt.prevHash, receipt.payload)
  ) {
    return result('bad_hash');
  }
  if (receipt.publicKey !== signer.publicKey) return result('unknown_key');
  if (!signer.verifyReceipt(receipt)) return result('bad_signature');
  // Same answer as a missing entry: another person's data stays private.
  if (!canSeeEntry(user, payload)) return result('entry_missing');

  const { organizationId } = user;
  const [row, event] = await Promise.all([
    prisma.attendanceLedger.findFirst({
      where: { organizationId, eventId: payload.eventId },
    }),
    prisma.attendanceEvent.findFirst({
      where: { organizationId, id: payload.eventId },
    }),
  ]);
  return compareReceipt(receipt, row, event);
}
