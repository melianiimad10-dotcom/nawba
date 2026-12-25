import type { LedgerIssueKind, LedgerVerification } from '@nawba/shared';
import type { ChainBlockInfo } from '@/components/scene/chain-scene';

const WINDOW = 7;
/** Anomalies of the ledger itself, not only of the event it describes. */
const BREAKING: LedgerIssueKind[] = [
  'entry_modified',
  'chain_broken',
  'entry_missing',
];

/** Neighbouring entries to draw, centred on the first anomaly if there is one. */
export function chainWindow(report: LedgerVerification | null): ChainBlockInfo[] {
  if (!report) {
    return Array.from({ length: WINDOW }, () => ({ seq: 0, altered: false, breaks: false }));
  }
  const { issues } = report;
  const altered = new Set(issues.flatMap((issue) => issue.seq ?? []));
  const breaks = new Set(
    issues.flatMap((issue) => (BREAKING.includes(issue.kind) ? (issue.seq ?? []) : [])),
  );
  const head = Math.max(report.head?.seq ?? 1, 1);
  const size = Math.min(WINDOW, head);
  const [first] = [...altered].sort((a, b) => a - b);
  const centred = first === undefined ? head : first + Math.floor(size / 2);
  const last = Math.min(Math.max(centred, size), Math.max(head, first ?? 0));
  return Array.from({ length: size }, (_, index) => {
    const seq = last - size + 1 + index;
    return { seq, altered: altered.has(seq), breaks: breaks.has(seq) };
  });
}
