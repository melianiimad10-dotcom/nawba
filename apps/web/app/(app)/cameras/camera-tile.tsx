'use client';

import { useEffect, useRef, type RefObject } from 'react';
import type { CameraDto, CameraPurpose } from '@nawba/shared';
import { interpolate } from '@/lib/i18n/interpolate';
import type { Locale } from '@/lib/i18n/locales';
import type { LinkSnapshot, LinkState } from '@/lib/media/link';
import { cameraCopy, type CameraCopy, type TileState } from './copy';
import { STATE_TONES, TileNotice } from './tile-notice';
import { stampOf } from './time';
import { useCameraLink, useOnScreen } from './use-camera-link';
import { useNow } from './use-now';
import './tile.css';

/** The link speaks first; without one, the listed status explains the tile. */
export function tileState(
  camera: CameraDto,
  link: LinkState,
  purpose: CameraPurpose | null,
): TileState {
  if (camera.status === 'disabled') return 'disabled';
  if (link !== 'idle') return link;
  if (camera.status !== 'online') return camera.status;
  return purpose ? 'idle' : 'purpose';
}

function LiveVideo({ stream, label }: { stream: MediaStream | null; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.srcObject = stream;
    // Autoplay of a muted video only fails when the element goes away.
    if (stream) void video.play().catch(() => undefined);
    return () => {
      video.srcObject = null;
    };
  }, [stream]);
  return (
    <video
      ref={ref}
      muted
      playsInline
      autoPlay
      disablePictureInPicture
      aria-label={label}
    />
  );
}

/** Only measured values are shown; nothing appears before they exist. */
function Measures({ snapshot, t }: { snapshot: LinkSnapshot; t: CameraCopy }) {
  const { width, height, fps } = snapshot;
  return (
    <>
      {width && height ? (
        <bdi className="ops-number cam-measure" dir="ltr">
          {width}×{height}
        </bdi>
      ) : null}
      {fps !== null ? (
        <span className="cam-measure">{interpolate(t.wall.fps, { fps })}</span>
      ) : null}
    </>
  );
}

export interface CameraTileProps {
  camera: CameraDto;
  /** No video starts before the viewer states a purpose. */
  purpose: CameraPurpose | null;
  locale: Locale;
  /** Time zone of the organization. */
  timeZone: string;
  /** Key that enlarges this tile, shown on it. */
  shortcut?: number;
  main?: boolean;
  onSelect?: () => void;
}

/** One camera: live picture, identity, measurements, and an honest state. */
export function CameraTile(props: CameraTileProps) {
  const { camera, purpose, timeZone, locale, shortcut, main, onSelect } = props;
  const t = cameraCopy[locale];
  const ref = useRef<HTMLElement>(null);
  const visible = useOnScreen(ref as RefObject<HTMLElement | null>);
  const { snapshot, retry } = useCameraLink(camera, purpose, visible);
  const now = useNow();
  const state = tileState(camera, snapshot.state, purpose);
  return (
    <article
      ref={ref}
      className="ops cam-tile"
      data-state={state}
      data-main={main || undefined}
    >
      <LiveVideo stream={snapshot.stream} label={camera.name} />
      <TileNotice
        state={state}
        snapshot={snapshot}
        now={now}
        timeZone={timeZone}
        t={t}
        onRetry={retry}
      />
      <header className="cam-tile-top">
        {shortcut ? <kbd className="ops-number">{shortcut}</kbd> : null}
        <strong title={camera.name}>{camera.name}</strong>
        <span className="cam-place">
          {t.zones[camera.zone]} · {camera.branchName}
        </span>
      </header>
      {state === 'live' ? (
        <footer className="cam-tile-bottom">
          <span className="ops-status" data-tone={STATE_TONES.live}>
            {t.states.live.word}
          </span>
          <Measures snapshot={snapshot} t={t} />
          {now ? (
            <time className="ops-number cam-clock">
              <bdi dir="ltr">{stampOf(now, timeZone)}</bdi>
            </time>
          ) : null}
        </footer>
      ) : null}
      {onSelect ? (
        <button
          type="button"
          className="cam-select"
          onClick={onSelect}
          aria-label={
            main ? t.wall.back : interpolate(t.wall.enlarge, { name: camera.name })
          }
        />
      ) : null}
    </article>
  );
}
