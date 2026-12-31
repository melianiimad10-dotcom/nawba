'use client';

import { interpolate } from '@/lib/i18n/interpolate';
import type { Locale } from '@/lib/i18n/locales';
import type { ControlCopy } from './copy';
import { useRegister } from './use-control';

/** State of the sealed attendance register, with its latest fingerprint. */
export function RegisterPanel({
  t,
  timeZone,
}: {
  t: ControlCopy;
  locale: Locale;
  timeZone: string;
}) {
  const { report, pending, verify } = useRegister();
  const time = new Intl.DateTimeFormat('fr-DZ', {
    timeStyle: 'medium',
    hourCycle: 'h23',
    timeZone,
  });
  let tone = 'warn';
  let state = t.unknown;
  if (report) {
    tone = report.ok ? 'good' : 'bad';
    state = report.ok ? t.intact : interpolate(t.altered, { count: report.issueCount });
  }
  return (
    <section className="ops-panel control-register">
      <h2 className="ops-title">{t.register}</h2>
      <p>
        <span className="ops-status" data-tone={tone} role="status">
          {pending ? t.verifying : state}
        </span>
        <button type="button" className="ops-button" onClick={verify} disabled={pending}>
          {t.verify}
        </button>
      </p>
      {report ? (
        <>
          <code dir="ltr">{report.head?.hash ?? '—'}</code>
          <small>
            <span>{interpolate(t.entries, { count: report.entries })}</span>
            <span>
              {interpolate(t.verifiedAt, { time: time.format(new Date(report.checkedAt)) })}
            </span>
          </small>
        </>
      ) : null}
    </section>
  );
}
