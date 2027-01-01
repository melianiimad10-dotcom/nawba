'use client';

import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import type { OrganizationKind } from '@nawba/shared';
import { BrandMark } from '@/components/brand';
import { useMotionPaused } from '@/components/scene/live-canvas';
import { interpolate } from '@/lib/i18n/interpolate';
import type { Locale } from '@/lib/i18n/locales';
import { WORDS } from '@/lib/vocabulary';
import { countWall, type WallSnapshot } from '@/lib/wall';
import { Clock } from '../control/clock';
import { wallCopy } from './copy';
import { useMedia, useStoredChoice, useWall } from './use-wall';
import { WallGrid } from './wall-grid';
import { WallMap, type WallMapHandle } from './wall-map';
import { WallSide } from './wall-side';
import { showGroups, timeFormat } from './wall-view';
import './wall.css';

/** Beyond this the plates would be too small to mean anything. */
const MOST_IN_3D = 600;

function toggleFullScreen() {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen?.().catch(() => undefined);
}

interface WallRoomProps {
  /** Null when the first reading failed. */
  initial: WallSnapshot | null;
  kind: OrganizationKind;
  locale: Locale;
  timeZone: string;
}

/** Full screen: who is here, who is missing, and how fresh the figures are. */
function useWallRoomState({ initial, kind, locale, timeZone }: WallRoomProps) {
  const t = wallCopy[locale];
  const words = WORDS[kind][locale];
  const map = useRef<WallMapHandle>(null);
  const { paused } = useMotionPaused();
  const { snapshot, stale } = useWall(initial, (arrivals) => {
    if (!paused) map.current?.pulse(arrivals);
  });
  const [namesChoice, chooseNames] = useStoredChoice('nawba-wall-names');
  const [viewChoice, chooseView] = useStoredChoice('nawba-wall-view');
  const narrow = useMedia('(max-width: 760px)');
  const reduced = useMedia('(prefers-reduced-motion: reduce)');
  const [unavailable, setUnavailable] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  // Hidden until the choice is read: a name must never flash on a public screen.
  const hidden =
    namesChoice === undefined || (namesChoice === null ? kind === 'school' : namesChoice === 'hidden');
  const zone = snapshot?.timezone ?? timeZone;
  const listed = snapshot?.groups;
  const groups = useMemo(
    () => (listed ? showGroups(listed, zone, t, words, hidden) : []),
    [listed, zone, t, words, hidden],
  );
  const size = groups.reduce((sum, { people }) => sum + people.length, 0);
  const can3d = !narrow && !unavailable && size > 0 && size <= MOST_IN_3D;
  const in3d = can3d && (viewChoice ? viewChoice === '3d' : viewChoice === null && !reduced);
  const chosen = groups.find(({ key }) => key === selected);
  const counts = chosen?.counts ?? countWall(listed ?? []);
  const label = interpolate(t.scene, { ...counts });

  return {
    snapshot,
    t,
    stale,
    zone,
    locale,
    chosen,
    setSelected,
    chooseNames,
    hidden,
    can3d,
    chooseView,
    in3d,
    counts,
    groups,
    narrow,
    reduced,
    paused,
    words,
    map,
    setUnavailable,
    label,
  };
}

export function WallRoom(props: Parameters<typeof useWallRoomState>[0]) {
  const model = useWallRoomState(props);
  const {
    snapshot,
    t,
    stale,
    zone,
    locale,
    chosen,
    setSelected,
    in3d,
    counts,
    groups,
    narrow,
    reduced,
    paused,
    words,
    map,
    setUnavailable,
    label,
  } = model;
  let status = t.live;
  if (!snapshot) status = t.noData;
  else if (stale) {
    const time = timeFormat(zone).format(new Date(snapshot.readAt));
    status = interpolate(t.stale, { time });
  }
  const isLive = snapshot !== null && !stale;

  return (
    <main className="ops wall" data-stale={isLive ? undefined : ''}>
      <WallHeader {...model} status={status} isLive={isLive} />

      {snapshot ? (
        <WallSide
          counts={counts}
          groups={chosen ? [chosen] : groups}
          scope={chosen?.name ?? t.overview}
          whole={narrow || reduced || paused}
          {...{ words, t }}
        />
      ) : (
        <p className="ops-panel wall-side wall-none">{t.noData}</p>
      )}
      {in3d ? (
        <WallMap
          ref={map}
          selected={chosen?.key ?? null}
          onSelect={setSelected}
          onUnavailable={() => setUnavailable(true)}
          {...{ groups, label, locale }}
        />
      ) : (
        <WallGrid groups={chosen ? [chosen] : groups} label={label} />
      )}
    </main>
  );
}

function WallHeader({
  status,
  isLive,
  snapshot,
  t,
  zone,
  locale,
  chosen,
  setSelected,
  chooseNames,
  hidden,
  can3d,
  chooseView,
  in3d,
}: ReturnType<typeof useWallRoomState> & { status: string; isLive: boolean }) {
  return (
    <header className="wall-header">
      <div className="wall-brand">
        <BrandMark />
        <h1>{snapshot?.place ?? t.title}</h1>
        <span className="ops-status" data-tone={isLive ? 'good' : 'bad'} role="status">
          {status}
        </span>
      </div>
      <Clock locale={locale} timeZone={zone} />
      <div className="wall-actions">
        {chosen ? (
          <button type="button" className="ops-button" onClick={() => setSelected(null)}>
            {t.overview}
          </button>
        ) : null}
        <button type="button" className="ops-button" onClick={() => chooseNames(hidden ? 'shown' : 'hidden')}>
          {hidden ? t.showNames : t.hideNames}
        </button>
        {can3d ? (
          <button type="button" className="ops-button" onClick={() => chooseView(in3d ? 'grid' : '3d')}>
            {in3d ? t.viewGrid : t.view3d}
          </button>
        ) : null}
        <button type="button" className="ops-button" onClick={toggleFullScreen}>
          {t.full}
        </button>
        <Link href="/dashboard" className="ops-button">
          {t.back}
        </Link>
      </div>
    </header>
  );
}
