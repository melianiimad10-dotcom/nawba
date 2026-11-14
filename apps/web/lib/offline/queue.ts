export interface QueuedAttendanceEvent {
  id: string;
  type: string;
  occurredAt: string;
  deviceId?: string;
  queuedAt: string;
}

const STORAGE_KEY = 'workforce.offline.attendance.v1';
export const QUEUE_CHANGE_EVENT = 'workforce-queue-change';

function canUseStorage(): boolean {
  return typeof window !== 'undefined' && Boolean(window.localStorage);
}

export function readQueue(): QueuedAttendanceEvent[] {
  if (!canUseStorage()) {
    return [];
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter(
      (item): item is QueuedAttendanceEvent =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as QueuedAttendanceEvent).id === 'string' &&
        typeof (item as QueuedAttendanceEvent).type === 'string' &&
        typeof (item as QueuedAttendanceEvent).occurredAt === 'string',
    );
  } catch {
    return [];
  }
}

export function writeQueue(
  items: QueuedAttendanceEvent[],
): void {
  if (!canUseStorage()) {
    return;
  }

  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  window.dispatchEvent(new Event(QUEUE_CHANGE_EVENT));
}

export function enqueueAttendanceEvent(input: {
  type: string;
  occurredAt?: string;
  deviceId?: string;
}): QueuedAttendanceEvent {
  const queued: QueuedAttendanceEvent = {
    id: crypto.randomUUID(),
    type: input.type,
    occurredAt: input.occurredAt ?? new Date().toISOString(),
    ...(input.deviceId ? { deviceId: input.deviceId } : {}),
    queuedAt: new Date().toISOString(),
  };

  writeQueue([...readQueue(), queued]);
  return queued;
}

export async function flushQueue(
  fetcher: typeof fetch = fetch,
): Promise<{ synced: number; remaining: number }> {
  const items = readQueue();

  if (items.length === 0) {
    return { synced: 0, remaining: 0 };
  }

  const remaining: QueuedAttendanceEvent[] = [];
  let synced = 0;

  for (const item of items) {
    try {
      const response = await fetcher('/api/me/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: item.type,
          occurredAt: item.occurredAt,
          ...(item.deviceId ? { deviceId: item.deviceId } : {}),
        }),
      });

      // A duplicate or invalid sequence will not become valid on retry.
      if (response.ok || response.status === 400) {
        synced += 1;
      } else {
        remaining.push(item);
      }
    } catch {
      remaining.push(item);
    }
  }

  writeQueue(remaining);
  return { synced, remaining: remaining.length };
}
