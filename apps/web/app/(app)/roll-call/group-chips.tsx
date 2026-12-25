'use client';

import { fill, type RollCallCopy } from './copy';
import type { Chip, placeLabels, Totals } from './model';

/** Large choices with their counts: everyone, then each class, team or workshop. */
export function GroupChips({
  chips,
  totals,
  selected,
  severalPlaces,
  labels,
  t,
  onSelect,
}: {
  chips: Chip[];
  totals: Totals;
  selected: string | null;
  severalPlaces: boolean;
  labels: ReturnType<typeof placeLabels>;
  t: RollCallCopy;
  onSelect: (key: string | null) => void;
}) {
  const chip = (key: string | null, name: string, counts: Totals, place = '') => (
    <button
      key={key ?? 'all'}
      type="button"
      className="roll-chip"
      aria-pressed={selected === key}
      onClick={() => onSelect(key)}
    >
      <strong>
        <bdi>{name}</bdi>
      </strong>
      {place ? <small>{place}</small> : null}
      <span className="roll-chip-count">
        <bdi>
          {counts.present}/{counts.expected}
        </bdi>
      </span>
      {counts.expected > 0 ? (
        <small data-missing={counts.missing > 0 || undefined}>
          {counts.missing > 0 ? fill(t.chipMissing, { n: counts.missing }) : t.chipNone}
        </small>
      ) : null}
    </button>
  );
  return (
    <div className="roll-chips" role="group" aria-label={labels.groups}>
      {chip(null, t.all, totals)}
      {chips.map((group) =>
        chip(group.key, group.name ?? labels.noGroup, group, severalPlaces ? group.branchName : ''),
      )}
    </div>
  );
}
