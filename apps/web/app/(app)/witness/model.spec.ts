import type { WitnessRecord } from '@nawba/shared';
import { describeState } from './model';

const NOW = Date.parse('2026-12-24T08:00:00.000Z');
const checked = (checkedAt: string) =>
  ({ kept: { checkedAt } }) as unknown as WitnessRecord;

describe('describeState', () => {
  it.each([
    [undefined, 'loading'],
    [null, 'storage'],
    [{ kept: null } as unknown as WitnessRecord, 'none'],
    [checked('2026-12-24T07:00:00.000Z'), 'good'],
    [checked('2026-12-20T07:00:00.000Z'), 'stale'],
  ])('describes %j', (record, kind) => {
    expect(describeState(record, NOW).kind).toBe(kind);
  });
});
