'use client';

import { useEffect, useState } from 'react';
import type { LedgerVerification } from '@nawba/shared';
import type { ChainScene } from '@/components/scene/chain-scene';
import { LiveCanvas, type LiveScene } from '@/components/scene/live-canvas';
import type { PickPoint } from '@/components/scene/stage';
import { interpolate } from '@/lib/i18n/interpolate';
import { chainWindow } from './chain-window';
import { formatChange, type LedgerDisplay } from './format-change';

/** The chain in 3D. The same result is written in full below it. */
export function ChainView({
  report,
  scanning,
  display,
}: {
  report: LedgerVerification | null;
  scanning: boolean;
  display: LedgerDisplay;
}) {
  const { t, locale } = display;
  const [scene, setScene] = useState<LiveScene<ChainScene> | null>(null);
  const [hover, setHover] = useState<PickPoint | null>(null);

  useEffect(() => {
    if (!scene) return;
    if (scanning) scene.model.startScan();
    else if (report) scene.model.reveal(chainWindow(report));
    else scene.model.stopScan();
    scene.stage.refresh();
  }, [scene, scanning, report]);

  const load = async () => {
    const { ChainScene: Model } = await import('@/components/scene/chain-scene');
    return new Model(chainWindow(report), t.plates);
  };
  const issue = report?.issues.find((entry) => String(entry.seq) === hover?.key);
  return (
    <LiveCanvas
      className="ops ledger-chain"
      load={load}
      label={t.chain}
      locale={locale}
      onReady={setScene}
      onHover={(point) => {
        const top = point && scene?.model.topOf(Number(point.key));
        setHover(scene && point && top ? { key: point.key, ...scene.stage.project(top) } : point);
      }}
    >
      {hover && report ? (
        <div
          className="live-tag"
          style={{
            transform: `translate(${hover.x}px, ${hover.y}px) translate(-50%, calc(-100% - 6px))`,
          }}
        >
          <strong>{interpolate(t.issueEntry, { seq: hover.key })}</strong>
          <span>{issue ? t.issues[issue.kind] : t.intactEntry}</span>
          {issue?.changes.slice(0, 2).map((change) => {
            const { label, values } = formatChange(change, display);
            return values ? (
              <span key={change.field}>
                {label} · <bdi>{values.recorded}</bdi> → <bdi>{values.current}</bdi>
              </span>
            ) : null;
          })}
        </div>
      ) : null}
    </LiveCanvas>
  );
}
