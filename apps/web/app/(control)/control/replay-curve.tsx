import { memo, useMemo } from 'react';
import { axisTicks } from '@/app/(app)/dashboard/presence/time-axis';
import type { Replay } from '@/lib/replay';
import { drawReplay } from '@/lib/replay-view';
import type { ReplayCopy } from './replay-copy';

const LANES = ['arrivals', 'late', 'departures'] as const;
/** Width for which the hours are spaced; narrow screens show every other one. */
const AXIS_WIDTH = 700;

/** Legend and drawing of the whole day. Drawn once: only the needle moves. */
export const ReplayCurve = memo(function ReplayCurve({
  replay,
  timeZone,
  copy,
}: {
  replay: Replay;
  timeZone: string;
  copy: ReplayCopy;
}) {
  const chart = useMemo(() => drawReplay(replay), [replay]);
  const { span } = replay;
  return (
    <>
      <svg className="replay-curve" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
        <path d={`${chart.onSite}V100H0z`} data-area="" />
        <path d={chart.expected} data-line="expected" />
        <path d={chart.onSite} data-line="onSite" />
      </svg>
      {LANES.map((lane) => (
        <svg key={lane} className="replay-lane" data-lane={lane} viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
          <path d={chart.lanes[lane].path} />
        </svg>
      ))}
      <div className="replay-axis ops-number" aria-hidden="true">
        {axisTicks(span, AXIS_WIDTH, timeZone).map(({ at, label }, index) => (
          <span
            key={at}
            data-minor={index % 2 ? true : undefined}
            style={{ left: `${((at - span.start) / (span.end - span.start)) * 100}%` }}
          >
            {label}
          </span>
        ))}
      </div>
    </>
  );
});

/** What each line and lane means, with the totals of the day. */
export const ReplayLegend = memo(function ReplayLegend({
  replay,
  copy,
}: {
  replay: Replay;
  copy: ReplayCopy;
}) {
  const totals = useMemo(() => {
    const count = (test: (punch: Replay['punches'][number]) => boolean) =>
      replay.punches.filter(test).length;
    return {
      arrivals: count(({ type }) => type === 'check_in'),
      late: count(({ kind }) => kind === 'late'),
      departures: count(({ type }) => type === 'check_out'),
    };
  }, [replay]);
  return (
    <ul className="replay-legend">
      <li data-lane="onSite">{copy.lanes.onSite}</li>
      <li data-lane="expected">{copy.lanes.expected}</li>
      {LANES.map((lane) => (
        <li key={lane} data-lane={lane}>
          {copy.lanes[lane]} <b className="ops-number">{totals[lane]}</b>
        </li>
      ))}
    </ul>
  );
});
