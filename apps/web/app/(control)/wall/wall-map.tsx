'use client';

import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { LiveCanvas, type LiveScene } from '@/components/scene/live-canvas';
import type { WallScene } from '@/components/scene/wall-scene';
import type { Locale } from '@/lib/i18n/locales';
import type { Arrival } from '@/lib/wall';
import { toBlocks, type ShownGroup } from './wall-view';

/** Waves started together when several people arrive in one reading. */
const WAVES = 8;

export interface WallMapHandle {
  pulse(arrivals: Arrival[]): void;
}

interface WallMapProps {
  groups: ShownGroup[];
  selected: string | null;
  onSelect(key: string | null): void;
  onUnavailable(): void;
  label: string;
  locale: Locale;
  ref: Ref<WallMapHandle>;
}

/** The 3D arrangement, with one live title per group. */
export function WallMap(props: WallMapProps) {
  const { groups, selected, onSelect, onUnavailable, label, locale, ref } = props;
  const [scene, setScene] = useState<LiveScene<WallScene> | null>(null);
  const titles = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    scene?.model.setBlocks(toBlocks(groups));
    scene?.stage.refresh();
  }, [scene, groups]);
  useEffect(() => {
    scene?.model.focus(selected);
    scene?.stage.refresh();
  }, [scene, selected]);
  useImperativeHandle(ref, () => ({
    pulse(arrivals) {
      const oneByGroup = new Map(arrivals.map((arrival) => [arrival.groupKey, arrival.id]));
      for (const id of [...oneByGroup.values()].slice(0, WAVES)) scene?.model.pulse(id);
      scene?.stage.refresh();
    },
  }));

  const place = useCallback(({ model, stage }: LiveScene<WallScene>) => {
    for (const [key, element] of titles.current) {
      const ends = model.headerOf(key);
      if (!ends) continue;
      const [from, to] = [stage.project(ends[0]), stage.project(ends[1])];
      const [x, y] = [(from.x + to.x) / 2, (from.y + to.y) / 2];
      element.style.maxWidth = `${Math.abs(to.x - from.x).toFixed(0)}px`;
      element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
      element.style.visibility = 'visible';
    }
  }, []);
  const load = async (canvas: HTMLCanvasElement) => {
    const [{ WallScene: Model }] = await Promise.all([
      import('@/components/scene/wall-scene'),
      document.fonts.ready,
    ]);
    // A graphics driver can give up during a long day: the grid takes over.
    canvas.addEventListener('webglcontextlost', onUnavailable, { once: true });
    return new Model(toBlocks(groups), {
      aspect: canvas.clientWidth / Math.max(1, canvas.clientHeight),
      rtl: locale === 'ar',
      font: getComputedStyle(canvas).fontFamily,
    });
  };
  const toggle = (key: string) => onSelect(key === selected ? null : key);
  return (
    <LiveCanvas
      className="wall-scene"
      load={load}
      label={label}
      locale={locale}
      onReady={setScene}
      onUnavailable={onUnavailable}
      onFrame={place}
      onPick={toggle}
    >
      {groups.map(({ key, name, counts }) => (
        <button
          key={key}
          type="button"
          className="wall-group"
          aria-pressed={key === selected}
          ref={(element) => {
            if (element) titles.current.set(key, element);
            else titles.current.delete(key);
          }}
          onClick={() => toggle(key)}
        >
          <bdi>{name}</bdi>
          <span className="ops-number" dir="ltr">
            {counts.here}/{counts.expected}
          </span>
        </button>
      ))}
    </LiveCanvas>
  );
}
