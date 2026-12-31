'use client';

import { useEffect, useRef } from 'react';
import type { CameraDto } from '@nawba/shared';
import { useI18n } from '@/lib/i18n/client';
import { interpolate } from '@/lib/i18n/interpolate';
import { cameraCopy, type CameraCopy } from '../../copy';
import { STATE_TONES } from '../../tile-notice';
import { durationOf } from '../../time';
import { useNow } from '../../use-now';
import type { Lens } from './use-lens';
import { usePublisher } from './use-publisher';
import './publish.css';

const LENSES: readonly Lens[] = ['environment', 'user'];

type Publishing = ReturnType<typeof usePublisher>;

/** Large, single-purpose screen for the device that films. */
export function Publisher({ camera }: { camera: CameraDto }) {
  const { locale } = useI18n();
  const t = cameraCopy[locale];
  const publishing = usePublisher(camera.id);
  const { lens, interrupted, filming } = publishing;
  return (
    <div className="ops pub">
      <header className="pub-head">
        <div>
          <h1>{camera.name}</h1>
          <p>
            {t.zones[camera.zone]} · {camera.branchName}
          </p>
        </div>
        <LensChoice publishing={publishing} t={t} />
      </header>
      <Preview stream={lens.stream} mirrored={lens.facing === 'user'} t={t} />
      <PublishStatus publishing={publishing} t={t} />
      {lens.problem ? (
        <p className="pub-alert" data-tone="bad" role="alert">
          {t.publish.errors[lens.problem]}
        </p>
      ) : null}
      {interrupted && filming ? (
        <p className="pub-alert" role="alert">
          {t.publish.interrupted}
        </p>
      ) : null}
      <Controls publishing={publishing} t={t} />
      <p className="pub-note">
        {t.publish.description} {t.publish.videoOnly}
      </p>
    </div>
  );
}

function Preview({
  stream,
  mirrored,
  t,
}: {
  stream: MediaStream | null;
  mirrored: boolean;
  t: CameraCopy;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.srcObject = stream;
    if (stream) void video.play().catch(() => undefined);
  }, [stream]);
  return (
    <div className="ops-panel pub-preview">
      <video
        ref={ref}
        muted
        playsInline
        autoPlay
        data-mirrored={mirrored || undefined}
        aria-label={t.publish.preview}
      />
      {stream ? null : <p>{t.publish.noPreview}</p>}
    </div>
  );
}

function LensChoice({ publishing, t }: { publishing: Publishing; t: CameraCopy }) {
  const { lens, switchLens } = publishing;
  if (!lens.stream && !lens.opening) return null;
  const names: Record<Lens, string> = {
    environment: t.publish.rear,
    user: t.publish.front,
  };
  return (
    <div className="pub-lenses" role="group" aria-label={t.publish.source}>
      {LENSES.map((value) => (
        <button
          key={value}
          type="button"
          className="ops-button"
          aria-pressed={lens.facing === value}
          disabled={lens.opening}
          onClick={() => void switchLens(value)}
        >
          {names[value]}
        </button>
      ))}
    </div>
  );
}

/** Connection state and measurements of what really leaves the device. */
function PublishStatus({ publishing, t }: { publishing: Publishing; t: CameraCopy }) {
  const { snapshot, startedAt, awake, filming, lens } = publishing;
  const now = useNow();
  const p = t.publish;
  const { state, width, height, fps, retryAt, attempt } = snapshot;
  const { word, hint } = p.states[state];
  const ready = state === 'idle' && lens.stream !== null;
  const seconds = retryAt && now ? Math.max(0, Math.ceil((retryAt - now) / 1000)) : null;
  const facts = [
    [p.resolution, width && height ? `${width}×${height}` : '—'],
    [p.rate, fps ?? '—'],
    [p.elapsed, startedAt && now ? durationOf((now - startedAt) / 1000) : '—'],
  ] as const;
  return (
    <section className="ops-panel pub-status" data-state={state}>
      <div role="status">
        <p className="ops-status" data-tone={STATE_TONES[state]}>
          {word}
        </p>
        <p className="pub-hint">{ready ? p.ready : hint}</p>
      </div>
      {seconds !== null ? (
        <p className="pub-hint">{interpolate(t.wall.nextTry, { attempt, seconds })}</p>
      ) : null}
      {filming ? (
        <dl>
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd className="ops-number" dir="ltr">
                {value}
              </dd>
            </div>
          ))}
          <div>
            <dt>{p.awake}</dt>
            <dd>{awake ? p.awakeOn : p.awakeOff}</dd>
          </div>
        </dl>
      ) : null}
    </section>
  );
}

function Controls({ publishing, t }: { publishing: Publishing; t: CameraCopy }) {
  const { lens, filming, start, stop, release, switchLens } = publishing;
  const p = t.publish;
  if (!lens.stream) {
    return (
      <div className="pub-controls">
        <button
          type="button"
          className="ops-button"
          data-primary
          disabled={lens.opening}
          onClick={() => void switchLens(lens.facing)}
        >
          {lens.opening ? p.allowing : p.allow}
        </button>
      </div>
    );
  }
  return (
    <div className="pub-controls">
      {filming ? (
        <button type="button" className="ops-button" data-stop onClick={stop}>
          {p.stop}
        </button>
      ) : (
        <button type="button" className="ops-button" data-primary onClick={start}>
          {p.start}
        </button>
      )}
      <button type="button" className="ops-button" onClick={release}>
        {p.release}
      </button>
    </div>
  );
}
