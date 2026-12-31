import { withSyncLock } from './sync-lock';

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

type Callback = (lock: unknown) => Promise<void>;

/** Minimal exclusive lock manager honouring `ifAvailable`. */
function fakeLocks(options: { deny?: boolean } = {}) {
  const taken = new Set<string>();
  const requests: Array<{ name: string; ifAvailable: unknown }> = [];
  return {
    requests,
    request: jest.fn(async (name: string, opts: { ifAvailable: true }, cb: Callback) => {
      requests.push({ name, ifAvailable: opts.ifAvailable });
      if (options.deny || taken.has(name)) return cb(null);
      taken.add(name);
      try {
        return await cb({ name, mode: 'exclusive' });
      } finally {
        taken.delete(name);
      }
    }),
  };
}

const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

function setNavigator(value: unknown) {
  Object.defineProperty(globalThis, 'navigator', { value, configurable: true, writable: true });
}

afterEach(() => {
  if (original) Object.defineProperty(globalThis, 'navigator', original);
  else delete (globalThis as { navigator?: unknown }).navigator;
});

describe.each([
  ['without Web Locks', () => setNavigator({})],
  ['without navigator', () => setNavigator(undefined)],
  ['with Web Locks', () => setNavigator({ locks: fakeLocks() })],
])('withSyncLock %s', (_label, setup) => {
  beforeEach(() => setup());

  it('skips a concurrent call on the same key without running it', async () => {
    const gate = deferred<string>();
    const first = jest.fn(() => gate.promise);
    const second = jest.fn(async () => 'second');

    const p1 = withSyncLock('owner-a', first);
    // Resolves immediately; would time out if it waited for the first run.
    await expect(withSyncLock('owner-a', second)).resolves.toBeUndefined();
    expect(second).not.toHaveBeenCalled();

    gate.resolve('first');
    await expect(p1).resolves.toBe('first');
    expect(first).toHaveBeenCalledTimes(1);

    // Released afterwards.
    await expect(withSyncLock('owner-a', second)).resolves.toBe('second');
  });

  it('runs distinct keys in parallel', async () => {
    const gateA = deferred<string>();
    const gateB = deferred<string>();
    const runA = jest.fn(() => gateA.promise);
    const runB = jest.fn(() => gateB.promise);

    const pA = withSyncLock('owner-a', runA);
    const pB = withSyncLock('owner-b', runB);
    await Promise.resolve();
    await Promise.resolve();
    expect(runA).toHaveBeenCalledTimes(1);
    expect(runB).toHaveBeenCalledTimes(1);

    gateB.resolve('b');
    gateA.resolve('a');
    await expect(Promise.all([pA, pB])).resolves.toEqual(['a', 'b']);
  });

  it('propagates a rejection once, without retry, and releases the key', async () => {
    const error = new Error('network down');
    const failing = jest.fn(async () => {
      throw error;
    });

    await expect(withSyncLock('owner-a', failing)).rejects.toBe(error);
    expect(failing).toHaveBeenCalledTimes(1);

    const next = jest.fn(async () => 'ok');
    await expect(withSyncLock('owner-a', next)).resolves.toBe('ok');
    expect(next).toHaveBeenCalledTimes(1);
    expect(failing).toHaveBeenCalledTimes(1);
  });
});

describe('withSyncLock with Web Locks', () => {
  it('requests a namespaced lock with ifAvailable', async () => {
    const locks = fakeLocks();
    setNavigator({ locks });

    await expect(withSyncLock('owner-a', async () => 42)).resolves.toBe(42);
    expect(locks.requests).toEqual([{ name: 'nawba.offline.sync.owner-a', ifAvailable: true }]);
  });

  it('returns undefined without running when another tab holds the lock', async () => {
    const locks = fakeLocks({ deny: true });
    setNavigator({ locks });
    const run = jest.fn(async () => 'never');

    await expect(withSyncLock('owner-a', run)).resolves.toBeUndefined();
    expect(run).not.toHaveBeenCalled();

    // The local guard was released despite the refusal.
    setNavigator({});
    await expect(withSyncLock('owner-a', async () => 'later')).resolves.toBe('later');
  });

  it('does not call the lock manager when the key is busy locally', async () => {
    const locks = fakeLocks();
    setNavigator({ locks });
    const gate = deferred<void>();

    const p1 = withSyncLock('owner-a', () => gate.promise);
    await expect(withSyncLock('owner-a', async () => undefined)).resolves.toBeUndefined();
    expect(locks.request).toHaveBeenCalledTimes(1);

    gate.resolve();
    await p1;
  });
});
