import type { LedgerCopy } from './copy';

/** English strings of the attendance proof page. */
export const en: LedgerCopy = {
  title: 'Attendance proofs',
  description:
    'Every attendance event is sealed with a hash that depends on the event before it. If someone changes a time or deletes an event in the database, it shows here.',
  chain: 'Company ledger',
  chainHint:
    'Nawba recomputes every hash and compares it with the current attendance events.',
  verify: 'Verify the whole chain',
  intact: 'The ledger is intact',
  intactHint:
    'Every event matches what was recorded and the chain is unbroken.',
  altered: 'The ledger does not match the data',
  issueCount: 'Problems found: {count}',
  listLimited: 'Only the first {count} are shown.',
  notChecked:
    'The check did not finish, so nothing can be concluded. Try again.',
  entries: 'Entries',
  backfilled: 'Older than the ledger',
  backfilledHint:
    'Events that existed before the ledger was installed: the entry only attests their state on that day.',
  head: 'Hash of the last entry',
  headNone: 'No entries yet',
  checkedAt: 'Checked at',
  checkpoint: 'Download a checkpoint',
  checkpointHint:
    'Keep this signed file outside Nawba: it will expose a complete rewrite of the ledger.',
  checkpointError: 'The checkpoint could not be downloaded.',
  copy: 'Copy',
  copied: 'Copied',
  copyFailed: 'Could not copy. Select the text and copy it.',
  issueEntry: 'Entry {seq}',
  intactEntry: 'Matches the ledger',
  plates: { good: 'Valid', bad: 'Forged', after: 'Unproven' },
  issues: {
    event_modified: 'Event changed after it was recorded',
    event_deleted: 'Event deleted after it was recorded',
    event_unrecorded: 'Event added without going through the ledger',
    entry_modified: 'Ledger entry changed',
    chain_broken: 'Chain broken before this entry',
    entry_missing: 'Entry missing from the ledger',
  },
  change: 'recorded {recorded}, now {current}',
  textChanged: 'text changed (only its hash is kept)',
  none: 'none',
  fields: {
    organizationId: 'Company',
    seq: 'Entry number',
    eventId: 'Event',
    employeeId: 'Employee',
    branchId: 'Branch',
    type: 'Type',
    source: 'Source',
    occurredAt: 'Event time',
    createdAt: 'Entry time',
    createdByUserId: 'Entered by',
    deviceId: 'Device',
    reason: 'Reason',
  },
  types: {
    check_in: 'Check-in',
    check_out: 'Check-out',
    break_start: 'Break start',
    break_end: 'Break end',
    temporary_exit: 'Temporary exit',
    return: 'Return',
  },
  sources: {
    kiosk: 'Kiosk',
    mobile: 'Phone',
    web: 'Web',
    manual: 'Manual entry',
    rfid: 'Badge',
    pin: 'PIN',
    qr: 'QR code',
  },
  mine: 'My proofs',
  mineHint:
    'Download the proof of each event and keep it: nobody can change your copy.',
  mineEmpty: 'A proof will appear here for each of your attendance events.',
  mineError: 'Your proofs could not be loaded. Reload the page.',
  existedBefore: 'Older than the ledger',
  receipt: 'Download proof',
  noReceipt: 'No proof: entry changed',
  previous: 'Newer',
  next: 'Older',
  page: 'Page {page} of {pages}',
  check: 'Check a proof',
  checkHint:
    'Choose a proof file or paste its content to compare it with what Nawba holds now.',
  file: 'Proof file (JSON)',
  paste: 'Or paste the content',
  checkAction: 'Check the proof',
  malformed: 'This is not a Nawba attendance proof, or it is incomplete.',
  checks: {
    valid: {
      title: 'Matches',
      text: 'The proof is authentic and the event has not changed.',
    },
    bad_hash: {
      title: 'Altered proof',
      text: 'The file content does not match its hash: it changed after it was issued.',
    },
    bad_signature: {
      title: 'Wrong signature',
      text: 'Nawba did not sign this content.',
    },
    unknown_key: {
      title: 'Unknown key',
      text: 'This file is signed with a key Nawba does not currently use: it is forged, or older than a key change.',
    },
    entry_missing: {
      title: 'No entry available',
      text: 'The signature is correct, but the entry is missing from the ledger or you are not allowed to see it.',
    },
    entry_changed: {
      title: 'Ledger changed',
      text: 'The current ledger does not match what was sealed at the time.',
    },
    event_changed: {
      title: 'Event changed',
      text: 'The event was changed after it was recorded.',
    },
    event_deleted: {
      title: 'Event deleted',
      text: 'The recorded event no longer exists.',
    },
  },
  independent: 'Verify without trusting Nawba',
  independentHint:
    'The standalone verifier works offline. Save it, and keep a copy of the public key elsewhere, such as on paper.',
  publicKey: 'Public key',
  keyError: 'The public key could not be loaded.',
  openVerifier: 'Open the standalone verifier',
};
