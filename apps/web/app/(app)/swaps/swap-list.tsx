import type { SwapDto } from '@nawba/shared';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel';
import type { Locale } from '@/lib/i18n/types';
import { fill } from '../fairness/copy';
import type { SwapsCopy } from './copy';
import { namesFor, showDay, STATUS_TONES } from './model';
import { SwapActions } from './swap-actions';
import { SwapDays, SwapProblems } from './swap-days';

function SwapItem({ swap, locale, t }: { swap: SwapDto; locale: Locale; t: SwapsCopy }) {
  const names = namesFor(swap, t);
  const days = (
    <SwapDays days={swap.days} names={names} mySide={swap.mySide} locale={locale} t={t} />
  );
  const waits = swap.canAnswer || swap.canDecide;
  return (
    <li className="swap-item">
      <div className="swap-head">
        <div>
          <h3>{fill(t.between, { a: swap.requesterName, b: swap.colleagueName })}</h3>
          <p>
            {fill(t.period, {
              from: showDay(swap.from, locale),
              to: showDay(swap.to, locale),
            })}
            {swap.canDecide ? ` · ${swap.branchName}` : ''}
          </p>
        </div>
        <Badge tone={STATUS_TONES[swap.status]}>{t.status[swap.status]}</Badge>
      </div>
      <p className="swap-reason">
        <strong>{t.reason}</strong> <bdi>{swap.reason}</bdi>
      </p>
      {swap.decidedByName ? (
        <p className="swap-reason">
          <strong>{fill(t.decidedBy, { name: swap.decidedByName })}</strong>{' '}
          <bdi>{swap.decisionNote}</bdi>
        </p>
      ) : null}
      {waits ? (
        days
      ) : (
        <details>
          <summary>{t.details}</summary>
          {days}
        </details>
      )}
      <SwapProblems problems={swap.problems} names={names} locale={locale} t={t} />
      <SwapActions swap={swap} t={t} />
    </li>
  );
}

export function SwapList({
  title,
  empty,
  swaps,
  locale,
  t,
}: {
  title: string;
  empty?: string;
  swaps: SwapDto[];
  locale: Locale;
  t: SwapsCopy;
}) {
  if (swaps.length === 0 && !empty) return null;
  return (
    <Panel>
      <PanelHeader title={title} />
      <PanelBody>
        {swaps.length === 0 ? (
          <EmptyState title={empty} />
        ) : (
          <ul className="swap-list">
            {swaps.map((swap) => (
              <SwapItem key={swap.id} swap={swap} locale={locale} t={t} />
            ))}
          </ul>
        )}
      </PanelBody>
    </Panel>
  );
}
