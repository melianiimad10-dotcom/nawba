import { memo, useMemo } from 'react';
import { clockLabel } from '@/app/(app)/dashboard/presence/time-axis';
import { interpolate } from '@/lib/i18n/interpolate';
import type { Punch, PunchKind } from '@/lib/replay';
import { groupPunches } from '@/lib/replay-view';
import type { ControlCopy } from './copy';
import type { ReplayCopy } from './replay-copy';

const SHOWN = 40;
const TONES: Record<PunchKind, string> = { in: 'good', late: 'warn', out: 'info' };

/** Punches up to the replayed instant, newest first, grouped by minute and branch. */
export const ReplayFeed = memo(function ReplayFeed({
  punches,
  known,
  t,
  copy,
  timeZone,
}: {
  punches: Punch[];
  known: number;
  t: ControlCopy;
  copy: ReplayCopy;
  timeZone: string;
}) {
  const groups = useMemo(() => groupPunches(punches, known, SHOWN), [punches, known]);
  return (
    <section className="ops-panel control-feed">
      <h2 className="ops-title">
        {copy.events} <span className="ops-number">{known}</span>
      </h2>
      {groups.length === 0 ? <p>{copy.noEvents}</p> : null}
      <ol>
        {groups.map(({ id, first, count }) => (
          <li key={id}>
            <time className="ops-number" dir="ltr">
              {clockLabel(first.at, timeZone)}
            </time>
            <div>
              <strong>
                <bdi>{first.name}</bdi>
              </strong>
              <span className="ops-status" data-tone={TONES[first.kind]}>
                {first.kind === 'late' ? copy.late : t.types[first.type]}
              </span>
            </div>
            <small>
              <bdi>{first.branchName}</bdi>
              {count > 1 ? <span>{interpolate(copy.others, { count: count - 1 })}</span> : null}
            </small>
          </li>
        ))}
      </ol>
    </section>
  );
});
