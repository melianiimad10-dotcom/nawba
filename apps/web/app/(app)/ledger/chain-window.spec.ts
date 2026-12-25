import type { LedgerIssue, LedgerVerification } from '@nawba/shared';
import { chainWindow } from './chain-window';

function report(head: number, issues: Partial<LedgerIssue>[] = []): LedgerVerification {
  return {
    ok: issues.length === 0,
    checkedAt: '2026-12-22T10:00:00.000Z',
    entries: head,
    backfilled: 0,
    head: head ? { seq: head, hash: '0'.repeat(64) } : null,
    issueCount: issues.length,
    issues: issues as LedgerIssue[],
  };
}
const numbers = (value: LedgerVerification) => chainWindow(value).map(({ seq }) => seq);

describe('chainWindow', () => {
  it('shows unnumbered blocks before the first verification', () => {
    expect(chainWindow(null).every(({ seq, altered }) => seq === 0 && !altered)).toBe(true);
  });

  it('shows the last entries of an intact chain', () => {
    expect(numbers(report(110))).toEqual([104, 105, 106, 107, 108, 109, 110]);
    expect(numbers(report(3))).toEqual([1, 2, 3]);
  });

  it('centres the first anomaly and stays inside the chain', () => {
    expect(numbers(report(110, [{ kind: 'event_modified', seq: 50 }]))).toEqual([47, 48, 49, 50, 51, 52, 53]);
    expect(numbers(report(110, [{ kind: 'event_modified', seq: 2 }]))).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(numbers(report(110, [{ kind: 'event_modified', seq: 110 }]))[6]).toBe(110);
  });

  it('separates a changed event from a broken ledger', () => {
    const at = (kind: LedgerIssue['kind']) =>
      chainWindow(report(20, [{ kind, seq: 10 }])).find(({ seq }) => seq === 10);
    expect(at('event_modified')).toMatchObject({ altered: true, breaks: false });
    expect(at('chain_broken')).toMatchObject({ altered: true, breaks: true });
  });

  it('ignores anomalies without a place in the chain', () => {
    const blocks = chainWindow(report(9, [{ kind: 'event_unrecorded', seq: null }]));
    expect(blocks.some(({ altered }) => altered)).toBe(false);
  });
});
