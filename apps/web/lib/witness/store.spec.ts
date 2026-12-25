import type { WitnessRecord } from '@nawba/shared';
import { markReported, readRecord, saveRecord, takeTurn } from './store';

const owner = { userId: 'user', organizationId: 'company' };
const values = new Map<string, string>();
const record = (changes: object) =>
  ({ ...readRecord(owner).record, ...changes }) as WitnessRecord;

beforeEach(() => {
  values.clear();
  Object.assign(globalThis, {
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, value),
    },
    window: { dispatchEvent: () => true },
  });
});

describe('witness store', () => {
  it('separates accounts and companies', () => {
    saveRecord(owner, null, record({ kept: 'mine' }));
    expect(readRecord({ ...owner, userId: 'other' }).raw).toBeNull();
    expect(readRecord({ ...owner, organizationId: 'other' }).raw).toBeNull();
    expect(readRecord(owner).record.kept).toBe('mine');
  });

  it('does not let a slow tab replace a newer state', () => {
    saveRecord(owner, null, record({ kept: 'newer' }));
    const stored = saveRecord(owner, null, record({ kept: 'older' }));
    expect(stored.kept).toBe('newer');
  });

  it('always adds a contradiction, and never replaces the first one', () => {
    saveRecord(owner, null, record({ kept: 'newer' }));
    const first = { detectedAt: '1' };
    saveRecord(owner, null, record({ kept: 'k', conflict: first }));
    saveRecord(owner, null, record({ conflict: { detectedAt: '2' } }));
    expect(readRecord(owner).record.conflict).toEqual(first);
    markReported(owner, '2');
    expect(readRecord(owner).record.reported).toBe(false);
    markReported(owner, '1');
    expect(readRecord(owner).record.reported).toBe(true);
  });

  it('refuses unreadable content instead of starting afresh', () => {
    saveRecord(owner, null, record({}));
    const [key] = values.keys();
    values.set(key, '{');
    expect(() => readRecord(owner)).toThrow();
    values.set(key, '{"version":2}');
    expect(() => readRecord(owner)).toThrow('Unknown');
  });

  it('spaces the checks, whatever the clock does', () => {
    expect(takeTurn(owner, 1000, 500)).toBe(true);
    expect(takeTurn(owner, 1400, 500)).toBe(false);
    expect(takeTurn(owner, 1500, 500)).toBe(true);
    expect(takeTurn(owner, 900, 500)).toBe(true);
    expect(takeTurn(owner, 901, 0)).toBe(true);
  });
});
