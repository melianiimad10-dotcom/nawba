import type { StaffingDto, StaffingGap } from '@nawba/shared';
import { Badge } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button-link';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel';
import type { Locale } from '@/lib/i18n/types';
import { fill } from '../fairness/copy';
import type { StaffingCopy } from './copy';
import { clock, facts, number, showDay, totals } from './model';

/** Above this number of gaps, the lists of people start closed. */
const OPEN_LISTS = 3;

export function StaffingGaps({
  result,
  branchId,
  locale,
  t,
}: {
  result: StaffingDto;
  branchId: string;
  locale: Locale;
  t: StaffingCopy;
}) {
  const { gaps, people, shifts } = result;
  // Without any shift, "no shift is short" would be misleading.
  if (shifts.length === 0) return null;
  const names = new Map(people.map(({ id, name }) => [id, name]));
  const byId = new Map(shifts.map((shift) => [shift.id, shift]));
  return (
    <Panel>
      <PanelHeader title={t.gaps} description={gaps.length > 0 ? t.gapsHint : undefined} />
      <PanelBody>
        <p className="staffing-summary">
          {gaps.length > 0 ? fill(t.summary, totals(result)) : t.noGap}
        </p>
        {gaps.length > 0 ? (
          <>
            <ul className="staffing-gaps">
              {gaps.map((gap) => {
                const shift = byId.get(gap.shiftId);
                return (
                  <li key={`${gap.date} ${gap.shiftId}`}>
                    <h3>
                      {showDay(gap.date, locale)} · <bdi>{shift?.name}</bdi>{' '}
                      {shift ? (
                        <span dir="ltr">
                          {clock(shift.startMinute)}–{clock(shift.endMinute)}
                        </span>
                      ) : null}{' '}
                      <Badge tone="danger">{fill(t.short, { n: gap.missing })}</Badge>
                    </h3>
                    <Replacements
                      gap={gap}
                      names={names}
                      open={gaps.length <= OPEN_LISTS}
                      locale={locale}
                      t={t}
                    />
                  </li>
                );
              })}
            </ul>
            <p>{t.rules}</p>
            <div className="staffing-links">
              <ButtonLink href="/shifts">{t.openShifts}</ButtonLink>
              <ButtonLink href={`/fairness?branch=${branchId}`}>{t.openFairness}</ButtonLink>
            </div>
          </>
        ) : null}
      </PanelBody>
    </Panel>
  );
}

function Replacements({
  gap,
  names,
  open,
  locale,
  t,
}: {
  gap: StaffingGap;
  names: Map<string, string>;
  open: boolean;
  locale: Locale;
  t: StaffingCopy;
}) {
  const { blocked, candidates, candidateCount, missing, suggested } = gap;
  if (candidateCount === 0) {
    return (
      <p>
        {blocked
          ? fill(t.nobody, { reason: t.reasons[blocked.reason], n: blocked.count })
          : t.nobodyAtAll}
      </p>
    );
  }
  const left = missing - suggested.length;
  return (
    <>
      {suggested.length > 0 ? (
        <p>
          {t.suggested}{' '}
          {suggested.map((id, index) => (
            <span key={id}>
              {index > 0 ? ' · ' : ''}
              <bdi className="staffing-name">{names.get(id)}</bdi>
            </span>
          ))}
        </p>
      ) : null}
      {left > 0 ? <p className="staffing-left">{fill(t.left, { n: left })}</p> : null}
      <details open={open}>
        <summary>{fill(t.candidates, { n: candidateCount })}</summary>
        <ol>
          {candidates.map((candidate) => (
            <li key={candidate.employeeId}>
              <span>
                <bdi className="staffing-name">{names.get(candidate.employeeId)}</bdi>{' '}
                {fill(t.points, { n: number(candidate.points, locale) })}
              </span>
              <small>{facts(candidate, t, locale).join(' · ')}</small>
            </li>
          ))}
        </ol>
        {candidateCount > candidates.length ? (
          <p>{fill(t.first, { n: candidates.length })}</p>
        ) : null}
      </details>
    </>
  );
}
