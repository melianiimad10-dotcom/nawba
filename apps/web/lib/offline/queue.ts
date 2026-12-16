import type { AttendanceEventType, AttendanceOwner } from '@nawba/shared';
export const actionLabels = {
  check_in: 'checkIn',
  check_out: 'checkOut',
  break_start: 'breakStart',
  break_end: 'breakEnd',
  temporary_exit: 'temporaryExit',
  return: 'return',
} as const satisfies Record<AttendanceEventType, string>;

export interface QueuedAttendanceEvent {
  id: string;
  type: AttendanceEventType;
  occurredAt: string;
  attendanceDate?: string;
  deviceId?: string;
  rejected?: boolean;
}

// Keys written by builds released before the Nawba name. They are read
// only to recover punches that were still waiting on a device.
const LEGACY_KEY = 'workforce.offline.attendance.v1';
const PREVIOUS_NAMESPACE = 'workforce.offline.attendance.v2';
const NAMESPACE = 'nawba.offline.attendance.v2';
export const QUEUE_CHANGE_EVENT = 'nawba-queue-change';

/**
 * Storage is shared by accounts on the same browser. Include both the
 * account and its employee link in the namespace so a later relinking
 * cannot replay attendance for a different person.
 */
function prefix(owner: AttendanceOwner, namespace = NAMESPACE) {
  return [namespace, owner.organizationId, owner.userId, owner.employeeId, ''].join('.');
}

/**
 * Move this owner's punches saved under the previous namespace so they
 * are replayed instead of being left behind after the rename.
 */
function adoptPreviousEntries(owner: AttendanceOwner) {
  const from = prefix(owner, PREVIOUS_NAMESPACE);
  const to = prefix(owner);
  const keys: string[] = [];
  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i);
    if (key?.startsWith(from)) keys.push(key);
  }
  for (const key of keys) {
    const value = window.localStorage.getItem(key);
    const target = to + key.slice(from.length);
    if (value !== null && window.localStorage.getItem(target) === null)
      window.localStorage.setItem(target, value);
    window.localStorage.removeItem(key);
  }
}

/**
 * Legacy entries have no reliable owner. Detect them for the UI without
 * assigning them to whoever happens to sign in next.
 */
export function hasUnassignedEvents(): boolean {
  try {
    const items: unknown = JSON.parse(window.localStorage.getItem(LEGACY_KEY) ?? '[]');
    return Array.isArray(items) && items.length > 0;
  } catch {
    return false;
  }
}

/**
 * Read only the current owner’s records. Browser storage can contain
 * partial or outdated values, so validate the action and timestamp before
 * sorting. Replay order matters for paired check-in and check-out events.
 */
export function readQueue(owner: AttendanceOwner): QueuedAttendanceEvent[] {
  const items: QueuedAttendanceEvent[] = [];
  const namespace = prefix(owner);
  if (typeof window === 'undefined') return items;
  adoptPreviousEntries(owner);
  for (let i = 0; i < window.localStorage.length; i++) {
    const key = window.localStorage.key(i);
    if (!key?.startsWith(namespace)) continue;
    try {
      const item = JSON.parse(window.localStorage.getItem(key) ?? 'null');
      if (
        item &&
        key === namespace + item.id &&
        typeof item.type === 'string' &&
        Object.hasOwn(actionLabels, item.type) &&
        Number.isFinite(Date.parse(item.occurredAt))
      )
        items.push(item);
    } catch {
      // A damaged entry must not block other attendance events.
    }
  }
  return items.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
}

/**
 * Notify listeners in this document explicitly. The browser storage event
 * is delivered to other documents and would leave this tab stale.
 */
function save(owner: AttendanceOwner, item: QueuedAttendanceEvent) {
  window.localStorage.setItem(prefix(owner) + item.id, JSON.stringify(item));
  window.dispatchEvent(new Event(QUEUE_CHANGE_EVENT));
}

/**
 * Store each action under its own random key. Separate records let two
 * tabs append events without overwriting an entire serialized list.
 */
export function enqueueAttendanceEvent(
  owner: AttendanceOwner,
  input: Omit<QueuedAttendanceEvent, 'id' | 'rejected'>,
) {
  const item = { ...input, id: crypto.randomUUID() };
  save(owner, item);
  return item;
}

/**
 * Delete only the acknowledged entry. Other tabs may have appended new
 * events while the request was in flight.
 */
export function removeEvent(owner: AttendanceOwner, id: string) {
  window.localStorage.removeItem(prefix(owner) + id);
  window.dispatchEvent(new Event(QUEUE_CHANGE_EVENT));
}

/**
 * Replay serially to preserve attendance order. Stop on uncertain outcomes
 * and require a matching employee, action and timestamp before removal.
 * A validation rejection remains visible for review and is skipped on
 * the next automatic retry.
 */
export async function flushQueue(owner: AttendanceOwner, fetcher: typeof fetch = fetch) {
  let synced = 0;
  for (const item of readQueue(owner)) {
    if (item.rejected) continue;
    try {
      const response = await fetcher('/api/me/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: item.type,
          occurredAt: item.occurredAt,
          deviceId: item.deviceId,
          expectedOwner: owner,
        }),
      });
      if (response.ok) {
        const { event } = await response.json();
        if (
          !event?.id ||
          event.employeeId !== owner.employeeId ||
          event.type !== item.type ||
          Date.parse(event.occurredAt) !== Date.parse(item.occurredAt)
        )
          break;
        removeEvent(owner, item.id);
        synced++;
      } else if (response.status === 400) {
        if (window.localStorage.getItem(prefix(owner) + item.id))
          save(owner, { ...item, rejected: true });
      } else {
        break;
      }
    } catch {
      break;
    }
  }
  return { synced, remaining: readQueue(owner).length };
}
