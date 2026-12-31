'use client';

import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { LiveCanvas, type LiveScene } from '@/components/scene/live-canvas';
import type { MapScene, MapSite } from '@/components/scene/map-scene';
import type { Locale } from '@/lib/i18n/locales';
import type { PunchKind } from '@/lib/replay';

export interface SiteMapHandle {
  pulse(branchId: string, kind: PunchKind): void;
}

interface SiteMapProps {
  sites: (MapSite & { name: string; state: string })[];
  /** Staff of the tallest column, for a replayed day; null for the usual scale. */
  capacity: number | null;
  selected: string | null;
  onSelect(id: string | null): void;
  label: string;
  locale: Locale;
  ref: Ref<SiteMapHandle>;
}

/** Country map with one live label per branch. */
/** Room for a label above the highest point it can follow, in pixels. */
const LABEL_MARGIN = 48;

export function SiteMap({ sites, capacity, selected, onSelect, label, locale, ref }: SiteMapProps) {
  const [scene, setScene] = useState<LiveScene<MapScene> | null>(null);
  const labels = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    scene?.model.setCapacity(capacity);
    scene?.model.setSites(sites);
    scene?.stage.refresh();
  }, [scene, sites, capacity]);
  useEffect(() => {
    scene?.model.focus(selected);
    scene?.stage.refresh();
  }, [scene, selected]);
  useImperativeHandle(ref, () => ({
    pulse(branchId, kind) {
      scene?.model.pulse(branchId, kind);
      scene?.stage.refresh();
    },
  }));

  const place = useCallback(({ model, stage }: LiveScene<MapScene>) => {
    for (const [id, element] of labels.current) {
      const anchor = model.anchorOf(id);
      if (!anchor) continue;
      const { x, y } = stage.project(anchor);
      // A name stays readable even when its column reaches the top edge.
      const top = Math.max(y, LABEL_MARGIN);
      element.style.transform = `translate(${x.toFixed(1)}px, ${top.toFixed(1)}px)`;
      element.style.visibility = 'visible';
    }
  }, []);
  const load = async () => {
    const { MapScene: Model } = await import('@/components/scene/map-scene');
    return new Model(sites);
  };
  return (
    <LiveCanvas
      className="control-map"
      load={load}
      label={label}
      locale={locale}
      onReady={setScene}
      onFrame={place}
      onPick={(id) => onSelect(id === selected ? null : id)}
    >
      {sites.map((site) => (
        <button
          key={site.id}
          type="button"
          className="control-site"
          data-tone={site.tone}
          aria-pressed={site.id === selected}
          ref={(element) => {
            if (element) labels.current.set(site.id, element);
            else labels.current.delete(site.id);
          }}
          onClick={() => onSelect(site.id === selected ? null : site.id)}
        >
          <bdi>{site.name}</bdi>
          <span className="ops-number">{site.state}</span>
        </button>
      ))}
    </LiveCanvas>
  );
}
