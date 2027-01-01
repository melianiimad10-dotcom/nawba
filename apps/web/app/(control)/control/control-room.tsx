'use client';

import { useMemo, useRef, useState } from 'react';
import type { CameraDto } from '@nawba/shared';
import { CameraStrip } from '@/app/(app)/cameras/camera-strip';
import { useMotionPaused } from '@/components/scene/live-canvas';
import { countPresence, listEvents, type ControlSnapshot, type FeedEvent } from '@/lib/control';
import type { Locale } from '@/lib/i18n/locales';
import { punchKind } from '@/lib/replay';
import { todayIn } from '@/lib/replay-view';
import { ControlHeader } from './control-header';
import { controlCopy } from './copy';
import { EventFeed } from './event-feed';
import { PresencePanel, SiteList } from './panels';
import { RegisterPanel } from './register-panel';
import { ReplayBar } from './replay-bar';
import { replayCopy } from './replay-copy';
import { ReplayFeed } from './replay-feed';
import { liveSites, replaySites, toMapSites } from './room-view';
import { SiteMap, type SiteMapHandle } from './site-map';
import { useControl } from './use-control';
import { usePunches, useReplay } from './use-replay';
import './control.css';
import './replay.css';

/** Waves started together when several events arrive in one reading. */
const LIVE_WAVES = 8;

/** The whole company on one screen: live, or a recorded day played again. */
function useControlRoomState({
  initial,
  cameras,
  locale,
  timeZone,
}: {
  initial: ControlSnapshot;
  /** Null when the person may not watch cameras. */
  cameras: CameraDto[] | null;
  locale: Locale;
  timeZone: string;
}) {
  const t = controlCopy[locale];
  const copy = replayCopy[locale];
  const map = useRef<SiteMapHandle>(null);
  const { paused: still } = useMotionPaused();
  const [selected, setSelected] = useState<string | null>(null);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const [date, setDate] = useState<string | null>(null);

  const announce = (events: FeedEvent[]) => {
    setFresh(new Set(events.map(({ id }) => id)));
    if (still) return;
    const latest = new Map([...events].reverse().map((event) => [event.row.branchId, event]));
    for (const { row, ...event } of [...latest.values()].slice(0, LIVE_WAVES))
      map.current?.pulse(row.branchId, punchKind(row, event, snapshot.day.date));
  };
  const { snapshot, stale } = useControl(initial, announce, date !== null);
  const player = useReplay(date, still, (waves) => {
    for (const { branchId, kind } of waves) map.current?.pulse(branchId, kind);
  });
  const { day, branches } = snapshot;
  const { state, replay } = player;
  const { punches, known } = usePunches(player, selected);
  const events = useMemo(() => listEvents(day), [day]);
  const live = useMemo(() => liveSites(snapshot), [snapshot]);
  // The step stands for the state: nothing is redrawn while no figure changes.
  const step = state?.step;
  const replayed = useMemo(() => replaySites(branches, state), [branches, replay, step]);
  const sites = date ? replayed : live;
  const mapSites = useMemo(() => toMapSites(sites), [sites]);
  const chosen = sites.find(({ branch }) => branch.id === selected);
  const whole = date ? (state?.total ?? null) : countPresence(day, day.rows);

  // Without any camera, and during a replay, the map keeps the whole height.
  const shownCameras = cameras?.length && !date ? cameras : null;

  return {
    shownCameras,
    date,
    t,
    copy,
    stale,
    locale,
    timeZone,
    day,
    replay,
    player,
    setFresh,
    setDate,
    chosen,
    whole,
    sites,
    selected,
    setSelected,
    map,
    mapSites,
    punches,
    known,
    events,
    fresh,
  };
}

export function ControlRoom(props: Parameters<typeof useControlRoomState>[0]) {
  const model = useControlRoomState(props);
  const {
    shownCameras,
    date,
    t,
    copy,
    stale,
    locale,
    timeZone,
    day,
    replay,
    player,
    setFresh,
    setDate,
    sites,
    selected,
    setSelected,
    map,
    mapSites,
    punches,
    known,
    events,
    fresh,
  } = model;
  return (
    <main
      className="ops control"
      data-cameras={shownCameras ? true : undefined}
      data-replay={date ? true : undefined}
    >
      <ControlHeader
        {...{ t, copy, stale, locale, timeZone }}
        readAt={day.readAt}
        replay={date ? { date, at: replay ? player.at : null } : null}
        onReplay={() => {
          setFresh(new Set());
          setDate(date ? null : todayIn(timeZone));
        }}
      />
      <ControlSide {...model} />
      <SiteMap
        ref={map}
        sites={mapSites}
        capacity={replay?.branchPeak ?? null}
        selected={selected}
        onSelect={setSelected}
        label={t.map}
        locale={locale}
      />
      {date ? (
        <>
          <ReplayFeed {...{ punches, known, t, copy, timeZone }} />
          <ReplayBar {...{ player, date, copy, timeZone }} today={todayIn(timeZone)} onDate={setDate} />
        </>
      ) : (
        <EventFeed
          events={events.filter(({ row }) => !selected || row.branchId === selected)}
          fresh={fresh}
          {...{ t, locale, timeZone }}
        />
      )}
      {shownCameras ? (
        <div className="control-cameras">
          <CameraStrip
            cameras={selected ? shownCameras.filter(({ branchId }) => branchId === selected) : shownCameras}
            locale={locale}
            timeZone={timeZone}
          />
        </div>
      ) : null}
    </main>
  );
}

function ControlSide({
  date,
  t,
  locale,
  timeZone,
  day,
  chosen,
  whole,
  sites,
  selected,
  setSelected,
}: ReturnType<typeof useControlRoomState>) {
  return (
    <div className="control-side">
      <PresencePanel count={chosen ? chosen.count : whole} scope={chosen?.branch.name ?? t.country} t={t} />
      <SiteList sites={sites} selected={selected} onSelect={setSelected} t={t} />
      {/* The register is checked now: it does not belong to a recorded day. */}
      <div hidden={date !== null}>
        <RegisterPanel t={t} locale={locale} timeZone={timeZone} />
      </div>
    </div>
  );
}
