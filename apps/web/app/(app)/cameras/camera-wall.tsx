'use client';

import type { CSSProperties } from 'react';
import Link from 'next/link';
import type { CameraDto, CameraPurpose } from '@nawba/shared';
import { useI18n } from '@/lib/i18n/client';
import { interpolate } from '@/lib/i18n/interpolate';
import type { Locale } from '@/lib/i18n/locales';
import { CameraTile } from './camera-tile';
import { clockOf } from './time';
import { cameraCopy, type CameraCopy } from './copy';
import { PurposeBar, usePurpose } from './purpose-bar';
import { useCameraList } from './use-camera-list';
import { useWall, type Wall } from './use-wall';
import { WallToolbar } from './wall-toolbar';
import './cameras.css';

/** The video wall: purpose, controls, and the grid of live tiles. */
export function CameraWall({
  initial,
  timeZone,
  canManage,
}: {
  initial: CameraDto[];
  timeZone: string;
  canManage: boolean;
}) {
  const { locale } = useI18n();
  const t = cameraCopy[locale];
  const { cameras, staleSince } = useCameraList(initial);
  const [purpose, choosePurpose] = usePurpose();
  const wall = useWall(cameras);
  return (
    <div ref={wall.fullScreen.ref} className="ops cam-room">
      <header className="cam-head">
        <WallTitle cameras={wall.filtered} t={t} />
        {staleSince ? (
          <p className="ops-status" data-tone="warn" role="status">
            {interpolate(t.wall.stale, { time: clockOf(staleSince, timeZone) })}
          </p>
        ) : null}
        <WallToolbar cameras={cameras} wall={wall} t={t} />
        <nav className="cam-links" aria-label={t.wall.title}>
          <Link className="cam-link" href="/cameras/register">
            {t.wall.register}
          </Link>
          {canManage ? (
            <Link className="cam-link" href="/cameras/manage">
              {t.wall.manage}
            </Link>
          ) : null}
        </nav>
      </header>
      {cameras.length ? (
        <PurposeBar purpose={purpose} locale={locale} onChoose={choosePurpose} />
      ) : null}
      {wall.shown.length ? (
        <WallGrid wall={wall} purpose={purpose} timeZone={timeZone} locale={locale} />
      ) : (
        <div className="ops-panel cam-empty">
          <h2>{cameras.length ? t.wall.emptyBranch : t.wall.empty}</h2>
          <p>{t.wall.emptyHint}</p>
        </div>
      )}
      <p className="cam-shortcuts">
        <kbd dir="ltr">1–9</kbd> <kbd>F</kbd> <kbd>Esc</kbd>{' '}
        <span>{t.wall.shortcuts}</span>
      </p>
    </div>
  );
}

function WallTitle({ cameras, t }: { cameras: CameraDto[]; t: CameraCopy }) {
  const online = cameras.filter(({ status }) => status === 'online').length;
  return (
    <div className="cam-title">
      <h1>{t.wall.title}</h1>
      <p className="cam-muted">
        {interpolate(t.wall.online, { online, total: cameras.length })}
      </p>
    </div>
  );
}

/** Tiles keep their place in the page when one is enlarged, so no video restarts. */
function WallGrid({
  wall,
  purpose,
  timeZone,
  locale,
}: {
  wall: Wall;
  purpose: CameraPurpose | null;
  timeZone: string;
  locale: Locale;
}) {
  const t = cameraCopy[locale];
  const { shown, arrangement, enlarged } = wall;
  const { columns, rows } = arrangement;
  const free = enlarged ? 0 : Math.max(0, columns * rows - shown.length);
  const side = Math.max(shown.length - 1, 1);
  const style = {
    '--cam-columns': columns,
    '--cam-rows': enlarged ? Math.max(side, 4) : rows,
  } as CSSProperties;
  return (
    <div
      className="cam-grid"
      style={style}
      data-enlarged={enlarged ? true : undefined}
      data-alone={shown.length === 1 || undefined}
    >
      {shown.map((camera, index) => {
        const main = camera.id === enlarged;
        return (
          <CameraTile
            key={camera.id}
            camera={camera}
            purpose={purpose}
            locale={locale}
            timeZone={timeZone}
            shortcut={index + 1}
            main={main}
            onSelect={() => wall.setEnlargedId(main ? null : camera.id)}
          />
        );
      })}
      {Array.from({ length: free }, (_, index) => (
        <div key={`free-${index}`} className="cam-free">
          {t.wall.emptySlot}
        </div>
      ))}
    </div>
  );
}
