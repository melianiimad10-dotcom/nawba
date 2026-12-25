import type { MyFairnessDto } from '@nawba/shared';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel';
import type { Locale } from '@/lib/i18n/types';
import { fill, type FairnessCopy } from './copy';
import { showDate } from './dates';
import { share } from './model';

/** The employee's own figures against the team, without any colleague's name. */
export function MyShare({
  mine,
  locale,
  t,
}: {
  mine: MyFairnessDto;
  locale: Locale;
  t: FairnessCopy;
}) {
  const highest = Math.max(1, mine.highest);
  return (
    <Panel>
      <PanelHeader
        title={t.mine}
        description={fill(t.period, {
          from: showDate(mine.from, locale),
          to: showDate(mine.to, locale),
        })}
      />
      <PanelBody>
        <dl className="share-figures">
          {[
            [t.nights, mine.nights],
            [t.weekends, mine.weekendDays],
            [t.points, mine.points],
            [t.average, mine.average],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <div className="burden-bar" aria-hidden="true">
          <i data-kind="night" style={{ width: `${share(mine.points, highest)}%` }} />
          <b style={{ insetInlineStart: `${share(mine.average, highest)}%` }} />
        </div>
        <p>{fill(t.team, { low: mine.lowest, high: mine.highest })}</p>
      </PanelBody>
    </Panel>
  );
}
