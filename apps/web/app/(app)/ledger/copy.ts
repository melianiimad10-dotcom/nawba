import type { LedgerIssueKind, ReceiptCheckStatus } from '@nawba/shared';
import { ar } from './copy.ar';
import { en } from './copy.en';
import { fr } from './copy.fr';

export type VerdictText = { title: string; text: string };

/** Every string of the page; the three languages share this shape. */
export interface LedgerCopy {
  title: string;
  description: string;
  chain: string;
  chainHint: string;
  verify: string;
  intact: string;
  intactHint: string;
  altered: string;
  issueCount: string;
  listLimited: string;
  notChecked: string;
  entries: string;
  backfilled: string;
  backfilledHint: string;
  head: string;
  headNone: string;
  checkedAt: string;
  checkpoint: string;
  checkpointHint: string;
  checkpointError: string;
  copy: string;
  copied: string;
  copyFailed: string;
  issueEntry: string;
  intactEntry: string;
  /** Verdicts written on the plates of the 3D view. */
  plates: { good: string; bad: string; after: string };
  issues: Record<LedgerIssueKind, string>;
  change: string;
  textChanged: string;
  none: string;
  fields: Record<string, string>;
  types: Record<string, string>;
  sources: Record<string, string>;
  mine: string;
  mineHint: string;
  mineEmpty: string;
  mineError: string;
  existedBefore: string;
  receipt: string;
  noReceipt: string;
  previous: string;
  next: string;
  page: string;
  check: string;
  checkHint: string;
  file: string;
  paste: string;
  checkAction: string;
  malformed: string;
  checks: Record<ReceiptCheckStatus, VerdictText>;
  independent: string;
  independentHint: string;
  publicKey: string;
  keyError: string;
  openVerifier: string;
}

export const ledgerCopy = { ar, fr, en };
