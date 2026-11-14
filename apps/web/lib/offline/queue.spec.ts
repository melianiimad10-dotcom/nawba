import {
  enqueueAttendanceEvent,
  flushQueue,
  readQueue,
  writeQueue,
} from './queue';

interface FakeWindow {
  localStorage: {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
  };
  dispatchEvent(event: Event): boolean;
}

function installWindow(): void {
  const store = new Map<string, string>();

  const fakeWindow: FakeWindow = {
    localStorage: {
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => {
        store.set(key, value);
      },
      removeItem: (key) => {
        store.delete(key);
      },
    },
    dispatchEvent: jest.fn(),
  };

  (
    globalThis as unknown as { window: FakeWindow }
  ).window = fakeWindow;
}

describe('offline attendance queue', () => {
  beforeEach(() => {
    installWindow();
  });

  it('returns an empty queue for missing or corrupt storage', () => {
    expect(readQueue()).toEqual([]);

    window.localStorage.setItem(
      'workforce.offline.attendance.v1',
      '{not-json',
    );

    expect(readQueue()).toEqual([]);
  });

  it('enqueues an attendance event with its original occurredAt', () => {
    const queued = enqueueAttendanceEvent({
      type: 'check_in',
      occurredAt: '2026-11-09T08:00:00.000Z',
    });

    expect(queued.type).toBe('check_in');
    expect(queued.occurredAt).toBe('2026-11-09T08:00:00.000Z');
    expect(readQueue()).toEqual([queued]);
  });

  it('removes successfully synced events', async () => {
    enqueueAttendanceEvent({ type: 'check_in' });
    const fetcher = jest.fn().mockResolvedValue(
      new Response('{}', { status: 201 }),
    );

    const result = await flushQueue(
      fetcher as unknown as typeof fetch,
    );

    expect(result).toEqual({ synced: 1, remaining: 0 });
    expect(readQueue()).toEqual([]);
  });

  it('discards duplicate or invalid-sequence responses', async () => {
    enqueueAttendanceEvent({ type: 'check_in' });
    const fetcher = jest.fn().mockResolvedValue(
      new Response('{}', { status: 400 }),
    );

    const result = await flushQueue(
      fetcher as unknown as typeof fetch,
    );

    expect(result).toEqual({ synced: 1, remaining: 0 });
    expect(readQueue()).toEqual([]);
  });

  it('keeps events when the network fails', async () => {
    enqueueAttendanceEvent({ type: 'check_in' });
    const fetcher = jest
      .fn()
      .mockRejectedValue(new Error('offline'));

    const result = await flushQueue(
      fetcher as unknown as typeof fetch,
    );

    expect(result).toEqual({ synced: 0, remaining: 1 });
    expect(readQueue()).toHaveLength(1);
  });

  it('keeps events when the API is temporarily unavailable', async () => {
    enqueueAttendanceEvent({ type: 'check_in' });
    const fetcher = jest.fn().mockResolvedValue(
      new Response('{}', { status: 502 }),
    );

    const result = await flushQueue(
      fetcher as unknown as typeof fetch,
    );

    expect(result).toEqual({ synced: 0, remaining: 1 });
    expect(readQueue()).toHaveLength(1);
  });

  it('writes an empty queue without losing capacity to rerun', () => {
    writeQueue([]);
    expect(readQueue()).toEqual([]);
  });
});
