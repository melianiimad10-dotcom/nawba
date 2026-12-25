import Link from 'next/link';
import { BrandMark } from '@/components/brand';
import { clockLabel } from '@/app/(app)/dashboard/presence/time-axis';
import { interpolate } from '@/lib/i18n/interpolate';
import type { Locale } from '@/lib/i18n/locales';
import { Clock } from './clock';
import type { ControlCopy } from './copy';
import type { ReplayCopy } from './replay-copy';

interface HeaderProps {
  t: ControlCopy;
  copy: ReplayCopy;
  stale: boolean;
  readAt: string;
  locale: Locale;
  timeZone: string;
  /** Replayed day and instant; null when the screen is live. */
  replay: { date: string; at: number | null } | null;
  onReplay(): void;
}

const dateFormat = (locale: Locale, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale === 'ar' ? 'ar-DZ-u-nu-latn' : locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...options,
  });

function toggleFullScreen() {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen?.().catch(() => undefined);
}

/** Says at all times whether the screen is live, frozen or a recorded day. */
export function ControlHeader({
  t,
  copy,
  stale,
  readAt,
  locale,
  timeZone,
  replay,
  onReplay,
}: HeaderProps) {
  const time = new Intl.DateTimeFormat('fr-DZ', {
    timeStyle: 'medium',
    hourCycle: 'h23',
    timeZone,
  });
  let tone = stale ? 'bad' : 'good';
  let status = stale ? interpolate(t.stale, { time: time.format(new Date(readAt)) }) : t.live;
  if (replay) {
    const day = dateFormat(locale, { year: 'numeric', timeZone: 'UTC' });
    tone = 'warn';
    status = interpolate(copy.label, { date: day.format(new Date(replay.date)) });
  }
  return (
    <header className="control-header">
      <div className="control-brand">
        <BrandMark />
        <h1>{t.title}</h1>
        <span className="ops-status" data-tone={tone} role="status">
          {status}
        </span>
      </div>
      {replay ? (
        <div className="control-clock" data-replay="">
          <time className="ops-number" dir="ltr" aria-label={copy.time}>
            {replay.at === null ? '--:--' : clockLabel(replay.at, timeZone)}
          </time>
          <span>
            {replay.at === null ? '' : dateFormat(locale, { timeZone }).format(replay.at)}
          </span>
        </div>
      ) : (
        <Clock locale={locale} timeZone={timeZone} />
      )}
      <div className="control-actions">
        <button
          type="button"
          className="ops-button"
          data-primary={replay ? '' : undefined}
          onClick={onReplay}
        >
          {replay ? copy.close : copy.open}
        </button>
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
