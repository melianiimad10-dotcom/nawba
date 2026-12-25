import type { PresenceShift } from '@nawba/shared';
import Link from 'next/link';
import { interpolate } from '@/lib/i18n/interpolate';
import type { Locale } from '@/lib/i18n/locales';
import { presenceCopy } from './copy';
import type { Lane } from './model';
import { GROUP_OF, TONE_OF } from './state';
import { clockLabel } from './time-axis';

/** Pinned employee: planned hours and every event with its source. */
export function PresenceDetail({
  lane,
  timeZone,
  locale,
  canOpen,
  onClose,
}: {
  lane: Lane;
  timeZone: string;
  locale: Locale;
  canOpen: boolean;
  onClose: () => void;
}) {
  const t = presenceCopy[locale];
  const { row, state, odd } = lane;
  const time = (iso: string) => clockLabel(Date.parse(iso), timeZone);
  return (
    <aside className="presence-detail" aria-label={row.employeeName}>
      <header>
        <div>
          <h3>
            <bdi>{row.employeeName}</bdi>
          </h3>
          <p>
            <bdi className="ops-number">{row.employeeNumber}</bdi>
            <bdi>{row.branchName}</bdi>
          </p>
        </div>
        <button type="button" aria-label={t.close} title={t.close} onClick={onClose}>
          ×
        </button>
      </header>
      <p className="ops-status" data-tone={TONE_OF[GROUP_OF[state.key]]}>
        {t.states[state.key]}
      </p>
      <h4>{t.shift}</h4>
      {row.shifts.length === 0 ? <p>{t.noShift}</p> : null}
      {row.shifts.map((shift) => (
        <ShiftLine key={shift.date} shift={shift} time={time} locale={locale} />
      ))}
      <h4>{t.events}</h4>
      {row.events.length === 0 ? <p>{t.noEvent}</p> : null}
      <ol>
        {row.events.map(({ id, type, source, occurredAt }) => (
          <li key={id}>
            <time className="ops-number" dateTime={occurredAt}>
              {time(occurredAt)}
            </time>
            <span>
              {t.types[type]}
              {odd.has(id) ? <em>{t.odd}</em> : null}
            </span>
            <span>{t.sources[source]}</span>
          </li>
        ))}
      </ol>
      {canOpen ? (
        <Link className="ops-button" href={`/employees/${row.employeeId}`}>
          {t.openEmployee}
        </Link>
      ) : null}
    </aside>
  );
}

function ShiftLine({
  shift,
  time,
  locale,
}: {
  shift: PresenceShift;
  time: (iso: string) => string;
  locale: Locale;
}) {
  const t = presenceCopy[locale];
  return (
    <p>
      <bdi className="ops-number" dir="ltr">
        {time(shift.start)} – {time(shift.end)}
      </bdi>
      {shift.lateMinutes > 0 ? (
        <span data-tone="warn">{interpolate(t.lateBy, { minutes: shift.lateMinutes })}</span>
      ) : null}
      {shift.earlyLeaveMinutes > 0 ? (
        <span data-tone="warn">{interpolate(t.earlyBy, { minutes: shift.earlyLeaveMinutes })}</span>
      ) : null}
    </p>
  );
}
