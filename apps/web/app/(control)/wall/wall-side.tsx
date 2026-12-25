'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { interpolate } from '@/lib/i18n/interpolate';
import type { Words } from '@/lib/vocabulary';
import { pageOf, type WallCounts } from '@/lib/wall';
import type { WallCopy } from './copy';
import type { ShownGroup } from './wall-view';

/** Names shown together: each stays large enough for the back of a room. */
const PAGE = 8;
const TURN_MS = 8000;

/** Counts upwards while a list has several pages and may turn. */
function useTurn(active: boolean): number {
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setTurn((value) => value + 1), TURN_MS);
    return () => clearInterval(timer);
  }, [active]);
  return turn;
}

function MissingList({ groups, t, whole }: { groups: ShownGroup[]; t: WallCopy; whole: boolean }) {
  const missing = groups.flatMap(({ name, people }) =>
    people.filter(({ state }) => state === 'missing').map((person) => ({ ...person, group: name })),
  );
  const turn = useTurn(!whole && missing.length > PAGE);
  const { page, pages, items } = whole
    ? { page: 0, pages: 1, items: missing }
    : pageOf(missing, turn, PAGE);
  return (
    <>
      <ul className="wall-missing" data-whole={whole ? '' : undefined}>
        {items.map(({ id, label, group }) => (
          <li key={id}>
            <bdi>{label}</bdi>
            {groups.length > 1 ? <bdi className="wall-missing-group">{group}</bdi> : null}
          </li>
        ))}
      </ul>
      {pages > 1 ? (
        <p className="wall-range">
          {interpolate(t.range, {
            from: page * PAGE + 1,
            to: page * PAGE + items.length,
            count: missing.length,
          })}
        </p>
      ) : null}
    </>
  );
}

interface WallSideProps {
  counts: WallCounts;
  /** The groups concerned: one when it is chosen, otherwise all. */
  groups: ShownGroup[];
  scope: string;
  words: Words;
  t: WallCopy;
  /** Show the whole list at once, to be scrolled, instead of turning pages. */
  whole: boolean;
}

/** Very large count, the words, and who is missing. */
export function WallSide({ counts, groups, scope, words, t, whole }: WallSideProps) {
  const [here, expected] = [String(counts.here), String(counts.expected)];
  // Width of the figure in ems, so that it always fills the panel.
  const ems = here.length * 0.62 + (expected.length + 1.4) * 0.31 + 0.1;
  return (
    <section className="ops-panel wall-side">
      <h2>
        <bdi>{scope}</bdi>
      </h2>
      <p className="wall-count ops-number" dir="ltr" style={{ '--ems': ems } as CSSProperties}>
        <strong>{here}</strong>
        <span>{`/${expected}`}</span>
      </p>
      <p className="wall-words">{interpolate(t.here, { people: words.people })}</p>
      <dl>
        <div data-tone="late">
          <dt>{t.late}</dt>
          <dd className="ops-number">{counts.late}</dd>
        </div>
        <div>
          <dt>{t.later}</dt>
          <dd className="ops-number">{counts.waiting}</dd>
        </div>
      </dl>
      <h3>
        {t.missing} <span className="ops-number">{counts.missing}</span>
      </h3>
      {counts.missing > 0 ? (
        <MissingList groups={groups} t={t} whole={whole} />
      ) : (
        <p className="wall-none">{counts.expected > 0 ? t.nobodyMissing : t.nobodyExpected}</p>
      )}
    </section>
  );
}
