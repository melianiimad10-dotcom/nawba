import type { FeedEvent } from '@/lib/control';
import type { Locale } from '@/lib/i18n/locales';
import type { ControlCopy } from './copy';

const SHOWN = 40;
const TONES: Partial<Record<FeedEvent['type'], string>> = {
  check_in: 'good',
  return: 'good',
  break_end: 'good',
  check_out: 'info',
};

/** Latest attendance events, newest first. */
export function EventFeed({
  events,
  fresh,
  t,
  timeZone,
}: {
  events: FeedEvent[];
  fresh: ReadonlySet<string>;
  t: ControlCopy;
  locale: Locale;
  timeZone: string;
}) {
  const time = new Intl.DateTimeFormat('fr-DZ', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
    timeZone,
  });
  return (
    <section className="ops-panel control-feed">
      <h2 className="ops-title">
        {t.events} <span className="ops-number">{events.length}</span>
      </h2>
      {events.length === 0 ? <p>{t.noEvents}</p> : null}
      <ol aria-live="polite" aria-relevant="additions">
        {events.slice(0, SHOWN).map((event) => {
          const { row } = event;
          return (
            <li key={event.id} data-fresh={fresh.has(event.id) || undefined}>
              <time className="ops-number" dir="ltr">
                {time.format(new Date(event.occurredAt))}
              </time>
              <div>
                <strong>
                  <bdi>{row.employeeName}</bdi>
                </strong>
                <span className="ops-status" data-tone={TONES[event.type] ?? 'warn'}>
                  {t.types[event.type]}
                </span>
              </div>
              <small>
                <bdi>{row.branchName}</bdi>
                <span>{t.sources[event.source]}</span>
              </small>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
