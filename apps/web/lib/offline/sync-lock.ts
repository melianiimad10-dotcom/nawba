/**
 * Client-side coordination for offline replay. Two tabs (or two triggers in
 * the same tab) may try to flush the same queue at once; only one run per key
 * is allowed. A busy key is skipped, never awaited and never retried here.
 *
 * - A module-level Set always guards the current document.
 * - When the Web Locks API exists, an exclusive `ifAvailable` lock also
 *   guards other tabs of the same origin.
 *
 * This file does not touch queue contents or business rules.
 */

interface SyncLockManager {
  request(
    name: string,
    options: { ifAvailable: true },
    callback: (lock: unknown) => Promise<void>,
  ): Promise<unknown>;
}

const LOCK_PREFIX = 'nawba.offline.sync.';
const held = new Set<string>();

function lockManager(): SyncLockManager | undefined {
  if (typeof navigator === 'undefined' || navigator === null) return undefined;
  const locks = (navigator as unknown as { locks?: Partial<SyncLockManager> }).locks;
  return locks && typeof locks.request === 'function' ? (locks as SyncLockManager) : undefined;
}

/**
 * Run `run` only if no other run holds `key`. Returns its result, or
 * `undefined` without calling it when the key is busy in this document or,
 * where supported, in another tab. Errors from `run` propagate unchanged and
 * the key is always released.
 */
export async function withSyncLock<T>(
  key: string,
  run: () => Promise<T>,
): Promise<T | undefined> {
  // Checked and set synchronously, before any await, so same-tick callers see it.
  if (held.has(key)) return undefined;
  held.add(key);
  try {
    const locks = lockManager();
    if (!locks) return await run();

    let result: T | undefined;
    await locks.request(LOCK_PREFIX + key, { ifAvailable: true }, async (lock) => {
      if (!lock) return; // Another tab holds it: skip.
      result = await run();
    });
    return result;
  } finally {
    held.delete(key);
  }
}
