'use client';

import type { AttendanceOwner } from '@nawba/shared';
import { useEffect, useState } from 'react';
import { formatTime } from '@/lib/format';
import type { Locale } from '@/lib/i18n/types';
import { QUEUE_CHANGE_EVENT, readQueue } from '@/lib/offline/queue';
import { waitingAnswer } from './me-now';

/** Instant of the last punch of this day still kept on the device. */
function lastWaiting(owner: AttendanceOwner, date: string): string | null {
  try {
    return (
      readQueue(owner)
        .filter((item) => !item.rejected && item.attendanceDate === date)
        .map(({ occurredAt }) => occurredAt)
        .sort()
        .at(-1) ?? null
    );
  } catch {
    return null;
  }
}

/** The large sentence, then the punch that has not been sent yet. */
export function MeNowAnswer({
  answer,
  date,
  owner,
  timezone,
  locale,
}: {
  answer: string;
  date: string;
  owner: AttendanceOwner;
  timezone: string;
  locale: Locale;
}) {
  const [waitingAt, setWaitingAt] = useState<string | null>(null);
  const { organizationId, employeeId, userId } = owner;
  useEffect(() => {
    const read = () => setWaitingAt(lastWaiting({ organizationId, employeeId, userId }, date));
    read();
    const events = [QUEUE_CHANGE_EVENT, 'storage'];
    events.forEach((name) => window.addEventListener(name, read));
    return () => events.forEach((name) => window.removeEventListener(name, read));
  }, [organizationId, employeeId, userId, date]);
  return (
    <div className="me-now-answer" aria-live="polite">
      <p>{answer}</p>
      {waitingAt ? (
        <p className="me-now-waiting">
          {waitingAnswer(locale, formatTime(waitingAt, timezone, locale))}
        </p>
      ) : null}
    </div>
  );
}
