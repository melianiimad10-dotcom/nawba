import {
  enqueueAttendanceEvent,
  flushQueue,
  hasUnassignedEvents,
  readQueue,
} from './queue';

const owner = { organizationId: 'org', userId: 'alice', employeeId: 'emp-a' };
const other = { organizationId: 'org', userId: 'bob', employeeId: 'emp-b' };
const punch = { type: 'check_in' as const, occurredAt: '2026-03-02T07:00:00.000Z' };
const receipt = () =>
  Response.json(
    { event: { ...punch, id: 'confirmed', employeeId: owner.employeeId } },
    { status: 201 },
  );

beforeEach(() => {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: {
        get length() {
          return store.size;
        },
        key: (i: number) => [...store.keys()][i],
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      },
      dispatchEvent: jest.fn(),
    },
  });
});

it('retains original times and ignores damaged entries', () => {
  const item = enqueueAttendanceEvent(owner, punch);
  const key = window.localStorage.key(0)!;
  expect(readQueue(owner)).toEqual([item]);
  window.localStorage.setItem(key, 'broken');
  expect(readQueue(owner)).toEqual([]);
});

it('leaves events for other accounts and unassigned legacy events untouched', async () => {
  enqueueAttendanceEvent(owner, punch);
  window.localStorage.setItem('workforce.offline.attendance.v1', JSON.stringify([punch]));
  const send = jest.fn();
  await flushQueue(other, send);
  expect(send).not.toHaveBeenCalled();
  expect(readQueue(owner)).toHaveLength(1);
  expect(hasUnassignedEvents()).toBe(true);
});

it('removes only the acknowledged event, preserving new arrivals during a flush', async () => {
  enqueueAttendanceEvent(owner, punch);
  const send = jest.fn(async () => {
    enqueueAttendanceEvent(owner, {
      type: 'check_out',
      occurredAt: '2026-03-02T16:00:00.000Z',
    });
    return receipt();
  });
  await expect(flushQueue(owner, send)).resolves.toEqual({ synced: 1, remaining: 1 });
  expect(readQueue(owner)[0].type).toBe('check_out');
  expect(send).toHaveBeenCalledWith(
    '/api/me/attendance',
    expect.objectContaining({
      body: JSON.stringify({ ...punch, expectedOwner: owner }),
    }),
  );
});

it('retains rejected punches for manual review without sending them again', async () => {
  enqueueAttendanceEvent(owner, punch);
  const send = jest.fn(async () => new Response('{}', { status: 400 }));
  await expect(flushQueue(owner, send)).resolves.toEqual({ synced: 0, remaining: 1 });
  await flushQueue(owner, send);
  expect(send).toHaveBeenCalledTimes(1);
  expect(readQueue(owner)[0].rejected).toBe(true);
});

it.each([401, 403, 502])('keeps the original event after a %i', async (status) => {
  enqueueAttendanceEvent(owner, punch);
  await flushQueue(owner, async () => new Response(null, { status }));
  expect(readQueue(owner)[0]).toMatchObject(punch);
});

it('retains the event after a network failure or an incomplete receipt', async () => {
  enqueueAttendanceEvent(owner, punch);
  await flushQueue(owner, async () => {
    throw new Error('offline');
  });
  await flushQueue(owner, async () => Response.json({}));
  expect(readQueue(owner)).toHaveLength(1);
  await flushQueue(owner, async () => receipt());
  expect(readQueue(owner)).toHaveLength(0);
});

it('keeps a valid queue readable beside an entry with a non-string timestamp', () => {
  const first = enqueueAttendanceEvent(owner, punch);
  const key = window.localStorage.key(0)!;
  const bad = { ...punch, id: 'broken', occurredAt: 2026 };
  window.localStorage.setItem(key.slice(0, -first.id.length) + bad.id, JSON.stringify(bad));
  expect(readQueue(owner)).toEqual([first]);
});

it('does not remove or skip past an event with a malformed acknowledgment', async () => {
  const first = enqueueAttendanceEvent(owner, punch);
  const next = enqueueAttendanceEvent(owner, { ...punch, occurredAt: '2026-03-02T08:00:00Z' });
  const send = jest.fn(async () =>
    Response.json({ event: { ...punch, id: {}, employeeId: owner.employeeId } }),
  );
  await expect(flushQueue(owner, send)).resolves.toEqual({ synced: 0, remaining: 2 });
  expect(send).toHaveBeenCalledTimes(1);
  expect(readQueue(owner)).toEqual([first, next]);
});
