'use client';

import type { SystemStatusDto } from '@nawba/shared';
import { useEffect, useState, type ReactNode } from 'react';
import type { SystemCopy } from './copy';
import { chartPoints, formatBytes, formatDuration, overallTone, type Tone } from './model';

const REFRESH_MS = 5000;
const REQUEST_TIMEOUT_MS = 8000;
const HISTORY = 60;
const CHART = { width: 600, height: 90 };

/** Polls while the page is visible. A failed request means the server is lost. */
function useStatus(initial: SystemStatusDto | null) {
  const [status, setStatus] = useState(initial);
  const [history, setHistory] = useState<number[]>(
    initial?.database.latencyMs == null ? [] : [initial.database.latencyMs],
  );
  useEffect(() => {
    let busy = false;
    let active = true;
    const load = async () => {
      if (busy || document.hidden) return;
      busy = true;
      const next = await fetch('/api/system', {
        cache: 'no-store',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
        .then((response) => (response.ok ? (response.json() as Promise<SystemStatusDto>) : null))
        .catch(() => null);
      busy = false;
      if (!active) return;
      setStatus(next);
      const latency = next?.database.latencyMs;
      if (latency != null) setHistory((values) => [...values, latency].slice(-HISTORY));
    };
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  return { status, history };
}

function Server({
  name,
  state,
  tone,
  rows,
  children,
}: {
  name: string;
  state: string;
  tone: Tone;
  rows: [string, string][];
  children?: ReactNode;
}) {
  return (
    <section className="ops-panel server" data-tone={tone}>
      <header>
        <h2>{name}</h2>
        <span className="server-state">{state}</span>
      </header>
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className="ops-number">
              <bdi>{value}</bdi>
            </dd>
          </div>
        ))}
      </dl>
      {children}
    </section>
  );
}

function useServerRoomState({
  initial,
  locale,
  timeZone,
  t,
}: {
  initial: SystemStatusDto | null;
  locale: string;
  timeZone: string;
  t: SystemCopy;
}) {
  const { status, history } = useStatus(initial);
  const tone = overallTone(status);
  const time = (value: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone }).format(new Date(value));
  const milliseconds = (value: number | null) => (value === null ? '–' : `${value} ms`);
  const bytes = (value: number | null) => (value === null ? '–' : formatBytes(value, locale));
  const tones: Record<string, Tone> = { up: 'good', down: 'bad', off: 'off' };
  return { tone, t, status, time, locale, bytes, tones, milliseconds, history };
}

function ServerGrid({
  status,
  t,
  locale,
  bytes,
  tones,
  milliseconds,
  time,
}: ReturnType<typeof useServerRoomState>) {
  return (
    <>
      {status ? (
        <div className="server-grid">
          <Server
            name={t.app}
            state={t.up}
            tone="good"
            rows={[
              [t.uptime, formatDuration(status.api.uptimeSeconds, locale)],
              [t.memory, bytes(status.api.memoryBytes)],
              ['Node.js', status.api.node],
            ]}
          />
          <Server
            name={t.database}
            state={t[status.database.state]}
            tone={tones[status.database.state]}
            rows={[
              [t.latency, milliseconds(status.database.latencyMs)],
              [t.size, bytes(status.database.sizeBytes)],
              [
                t.connections,
                `${status.database.connections ?? '–'} / ${status.database.maxConnections ?? '–'}`,
              ],
              ['PostgreSQL', status.database.version ?? '–'],
            ]}
          />
          <Server
            name={t.video}
            state={t[status.video.state]}
            tone={tones[status.video.state]}
            rows={[[t.latency, milliseconds(status.video.latencyMs)]]}
          />
          {status.backup ? (
            <Server
              name={t.backup}
              state={status.backup.ok ? t.up : t.failed}
              tone={status.backup.ok ? 'good' : 'bad'}
              rows={[
                [
                  t.last,
                  status.backup.lastAt
                    ? time(status.backup.lastAt, { dateStyle: 'medium', timeStyle: 'short' })
                    : t.never,
                ],
                [t.size, bytes(status.backup.bytes)],
                [t.kept, String(status.backup.kept)],
                [t.free, bytes(status.backup.freeBytes)],
              ]}
            >
              <p className="server-note">
                {t.encrypted} {t.elsewhere}
              </p>
            </Server>
          ) : (
            <Server name={t.backup} state={t.off} tone="bad" rows={[]}>
              <p className="server-note">{t.noBackup}</p>
            </Server>
          )}
        </div>
      ) : null}
    </>
  );
}

export function ServerRoom(props: Parameters<typeof useServerRoomState>[0]) {
  const model = useServerRoomState(props);
  const { tone, t, status, time, history } = model;
  return (
    <div className="ops server-room">
      <header className="server-head" data-tone={tone}>
        <h1>{t.title}</h1>
        <p role="status">{!status ? t.lost : tone === 'good' ? t.allUp : t.problem}</p>
        {status ? (
          <p className="server-checked">
            {t.checked} <span className="ops-number">{time(status.checkedAt, { timeStyle: 'medium' })}</span>
          </p>
        ) : null}
      </header>
      <ServerGrid {...model} />
      {history.length > 1 ? (
        <section className="ops-panel server-chart">
          <h2 className="ops-title">{t.chart}</h2>
          <div dir="ltr">
            <span className="ops-number">{Math.max(...history, 1)}</span>
            <svg
              viewBox={`0 -2 ${CHART.width} ${CHART.height + 4}`}
              preserveAspectRatio="none"
              role="img"
              aria-label={`${t.chart} : ${history.at(-1)}`}
            >
              <polyline points={chartPoints(history, CHART.width, CHART.height)} />
            </svg>
          </div>
        </section>
      ) : null}
    </div>
  );
}
