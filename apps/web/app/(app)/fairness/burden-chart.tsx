import type { FairnessDto } from '@nawba/shared';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel';
import type { Locale } from '@/lib/i18n/types';
import { fill, type FairnessCopy } from './copy';
import { showDate } from './dates';
import { share } from './model';

/** One bar per person: nights, weekend days and public holidays, and the team average as a line. */
export function BurdenChart({
  fairness,
  locale,
  t,
}: {
  fairness: FairnessDto;
  locale: Locale;
  t: FairnessCopy;
}) {
  const { rows, average, from, to } = fairness;
  const highest = Math.max(1, ...rows.map(({ points }) => points));
  return (
    <Panel>
      <PanelHeader
        title={fill(t.period, { from: showDate(from, locale), to: showDate(to, locale) })}
        description={`${t.average} : ${average}`}
      />
      <PanelBody>
        <p className="burden-legend">
          <span data-kind="night">{t.nights}</span>
          <span data-kind="weekend">{t.weekends}</span>
          <span data-kind="average">{t.average}</span>
        </p>
        <ul className="burden">
          {[...rows]
            .sort((a, b) => b.points - a.points)
            .map((row) => (
              <li key={row.employeeId}>
                <div className="burden-name">
                  <strong>{row.employeeName}</strong>
                  <span>
                    {t.nights} {row.nights} · {t.weekends} {row.weekendDays}
                  </span>
                  {row.newcomer ? <span>{t.newcomer}</span> : null}
                </div>
                <div className="burden-bar" aria-hidden="true">
                  <i data-kind="night" style={{ width: `${share(row.nights, highest)}%` }} />
                  <i
                    data-kind="weekend"
                    style={{ width: `${share(row.weekendDays, highest)}%` }}
                  />
                  <i
                    data-kind="newcomer"
                    style={{
                      width: `${share(row.points - row.nights - row.weekendDays, highest)}%`,
                    }}
                  />
                  <b style={{ insetInlineStart: `${share(average, highest)}%` }} />
                </div>
                <strong className="burden-total">
                  {row.points}
                  <span className="sr-only"> {t.points}</span>
                </strong>
              </li>
            ))}
        </ul>
      </PanelBody>
    </Panel>
  );
}
