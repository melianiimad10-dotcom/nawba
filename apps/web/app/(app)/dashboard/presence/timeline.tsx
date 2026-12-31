'use client';

import { useEffect, useMemo, useState } from 'react';
import type { PresenceTimeline as Timeline } from '@nawba/shared';
import { interpolate } from '@/lib/i18n/interpolate';
import type { Locale } from '@/lib/i18n/locales';
import { presenceCopy } from './copy';
import { PresenceDetail } from './detail';
import { PresenceFigures } from './figures';
import {
  arrange,
  buildCoverage,
  buildLanes,
  summarize,
  timelineBounds,
  workingHours,
  type Selection,
} from './model';
import { PresencePlot, usePlotSize } from './plot';
import { clampView, clockLabel, HOUR, MINUTE, panView, zoomView, type Span } from './time-axis';
import { PresenceToolbar, type RangePreset } from './toolbar';
import { usePresence, type Feed, type NewEvent } from './use-presence';
import '../../../ops.css';
import './presence.css';
import './detail.css';

const HIGHLIGHT_MS = 4000;
const ANNOUNCED = 3;

interface TimelineProps {
  initial: Timeline;
  live: boolean;
  locale: Locale;
  /** Whether the reader may open employee files. */
  canOpen: boolean;
}

/** Who should be here, who is, and since when: one row per employee. */
export function PresenceTimeline({ initial, live, locale, canOpen }: TimelineProps) {
  const t = presenceCopy[locale];
  const feed = usePresence(initial, live);
  const { data, now } = feed;
  const [selection, setSelection] = useState<Selection>({ branch: '', group: '', sort: 'state' });
  const [pinned, setPinned] = useState<string | null>(null);
  const size = usePlotSize();
  const range = useRange(data, now, size.narrow);
  const fresh = useHighlight(feed.fresh);

  const lanes = useMemo(
    () => buildLanes(data.rows.filter(({ branchId }) => !selection.branch || branchId === selection.branch), now),
    [data.rows, selection.branch, now],
  );
  const coverage = useMemo(() => buildCoverage(lanes), [lanes]);
  const shown = useMemo(() => arrange(lanes, selection, locale), [lanes, selection, locale]);
  const pinnedLane = lanes.find(({ row }) => row.employeeId === pinned);
  if (data.rows.length === 0) return <p className="ops ops-panel presence-empty">{t.empty}</p>;
  return (
    <section className="ops ops-panel presence" aria-labelledby="presence-title">
      <PresenceHeader feed={feed} locale={locale} />
      <PresenceFigures
        figures={summarize(lanes, coverage, data.date, now)}
        past={!live}
        locale={locale}
      />
      <PresenceToolbar
        locale={locale}
        branches={branchesOf(data)}
        selection={selection}
        onSelection={(change) => setSelection({ ...selection, ...change })}
        presets={live ? ['day', 'work', 'recent'] : ['day', 'work']}
        preset={range.preset}
        onPreset={range.choose}
        onZoom={(factor) => {
          const { view, bounds } = range;
          range.move(zoomView(view, factor, (view.start + view.end) / 2, bounds));
        }}
        onPan={(share) => range.move(panView(range.view, share, range.bounds))}
      />
      <div className="presence-main" data-pinned={pinnedLane ? true : undefined}>
        <PresencePlot
          lanes={shown}
          view={range.view}
          bounds={range.bounds}
          nowLabel={live ? (isStale(feed) ? t.lastReading : t.now) : null}
          timeZone={data.timezone}
          onView={range.move}
          onPin={(id) => setPinned(id === pinned ? null : id)}
          {...{ coverage, now, locale, pinned, fresh, size }}
        />
        {pinnedLane ? (
          <PresenceDetail
            lane={pinnedLane}
            timeZone={data.timezone}
            onClose={() => setPinned(null)}
            {...{ locale, canOpen }}
          />
        ) : null}
      </div>
      {shown.length === 0 ? <p className="presence-empty">{t.noMatch}</p> : null}
      {data.truncated ? <p className="presence-empty">{t.truncated}</p> : null}
      <Legend locale={locale} />
    </section>
  );
}

const isStale = ({ status }: Feed) => status === 'network' || status === 'session';

function branchesOf({ rows }: Timeline) {
  const names = new Map(rows.map(({ branchId, branchName }) => [branchId, branchName]));
  return [...names].map(([id, name]) => ({ id, name }));
}

/** Visible range: a preset that follows the data, or a view chosen by hand. */
function useRange(data: Timeline, now: number, narrow: boolean) {
  const [choice, setChoice] = useState<RangePreset | Span | null>(null);
  const bounds = useMemo(() => timelineBounds(data), [data]);
  const current = choice ?? (narrow ? 'work' : 'day');
  const view = useMemo(() => {
    if (typeof current !== 'string') return clampView(current, bounds);
    if (current === 'work') return workingHours(data);
    if (current === 'recent')
      return clampView({ start: now - 3 * HOUR, end: now + 10 * MINUTE }, bounds);
    return { start: Date.parse(data.dayStart), end: Date.parse(data.dayEnd) };
  }, [current, bounds, data, now]);
  return {
    view,
    bounds,
    preset: typeof current === 'string' ? current : null,
    choose: setChoice as (preset: RangePreset) => void,
    move: setChoice as (view: Span) => void,
  };
}

/** Employees whose events have just arrived, for a few seconds. */
function useHighlight(events: NewEvent[]): Set<string> {
  const [ids, setIds] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (events.length === 0) return;
    setIds(new Set(events.map(({ row }) => row.employeeId)));
    const timer = setTimeout(() => setIds(new Set()), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [events]);
  return ids;
}

function PresenceHeader({ feed, locale }: { feed: Feed; locale: Locale }) {
  const t = presenceCopy[locale];
  const { status, data, fresh } = feed;
  const readAt = clockLabel(Date.parse(data.readAt), data.timezone);
  const stale = isStale(feed);
  const words = {
    live: t.live,
    past: t.past,
    connecting: t.connecting,
    network: interpolate(t.staleSince, { time: readAt }),
    session: interpolate(t.staleSince, { time: readAt }),
  };
  const tone = { live: 'good', past: undefined, connecting: undefined, network: 'bad', session: 'bad' };
  return (
    <header className="presence-header">
      <h2 id="presence-title">{t.title}</h2>
      <span className="ops-status" data-tone={tone[status]}>
        {words[status]}
      </span>
      <p role="status">
        {stale ? (status === 'session' ? t.staleSession : t.staleNetwork) : announce(fresh, data.timezone, locale)}
      </p>
    </header>
  );
}

/** Latest events in words, for the header and for screen readers. */
function announce(events: NewEvent[], timeZone: string, locale: Locale): string {
  const t = presenceCopy[locale];
  const latest = [...events].sort((a, b) => b.event.occurredAt.localeCompare(a.event.occurredAt));
  const texts = latest.slice(0, ANNOUNCED).map(({ row, event }) =>
    interpolate(t.announce, {
      time: clockLabel(Date.parse(event.occurredAt), timeZone),
      name: row.employeeName,
      type: t.types[event.type],
      source: t.sources[event.source],
    }),
  );
  const rest = latest.length - texts.length;
  if (rest > 0) texts.push(interpolate(t.more, { count: rest }));
  return texts.join(' · ');
}

function Legend({ locale }: { locale: Locale }) {
  const { legend, help } = presenceCopy[locale];
  return (
    <footer className="presence-footer">
      <ul>
        {(Object.keys(legend) as (keyof typeof legend)[]).map((key) => (
          <li key={key} data-key={key}>
            {legend[key]}
          </li>
        ))}
      </ul>
      <p id="presence-help">{help}</p>
    </footer>
  );
}
