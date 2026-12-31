'use client';

import { useMemo } from 'react';
import type { CameraDto, CameraPurpose } from '@nawba/shared';
import type { Locale } from '@/lib/i18n/locales';
import { CameraTile } from './camera-tile';
import { cameraCopy } from './copy';
import { PurposeBar, usePurpose } from './purpose-bar';
import { useCameraList } from './use-camera-list';
import './tile.css';

const MAX_STRIP = 4;

/** Cameras that answer come first. The choice is then kept, so tiles never jump. */
function chooseTiles(cameras: CameraDto[]): string[] {
  const online = cameras.filter(({ status }) => status === 'online');
  const others = cameras.filter(({ status }) => status !== 'online');
  return [...online, ...others].slice(0, MAX_STRIP).map(({ id }) => id);
}

/**
 * Up to four live tiles in a low band of another page. It fills the height
 * of its container and refreshes the states itself. Without a `purpose`
 * from the page, it asks for one before any video starts.
 */
export function CameraStrip({
  cameras: initial,
  purpose: given,
  locale,
  timeZone,
}: {
  cameras: CameraDto[];
  purpose?: CameraPurpose | null;
  locale: Locale;
  timeZone: string;
}) {
  const { cameras } = useCameraList(initial);
  const [chosen, choosePurpose] = usePurpose();
  const members = initial.map(({ id }) => id).join();
  // Only membership matters: a status change must not reorder the tiles.
  const ids = useMemo(() => chooseTiles(initial), [members]);
  const shown = ids.flatMap((id) => cameras.find((camera) => camera.id === id) ?? []);
  if (!shown.length) {
    return <p className="cam-strip-empty">{cameraCopy[locale].wall.empty}</p>;
  }
  return (
    <div className="ops cam-strip">
      {given === undefined ? (
        <PurposeBar purpose={chosen} locale={locale} onChoose={choosePurpose} />
      ) : null}
      <div className="cam-strip-tiles">
        {shown.map((camera) => (
          <CameraTile
            key={camera.id}
            camera={camera}
            purpose={given === undefined ? chosen : given}
            locale={locale}
            timeZone={timeZone}
          />
        ))}
      </div>
    </div>
  );
}
