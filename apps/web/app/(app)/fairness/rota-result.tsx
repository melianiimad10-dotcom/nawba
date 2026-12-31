'use client';

import type { RotaPreviewDto, ShiftDto } from '@nawba/shared';
import { Button } from '@/components/ui/button';
import type { Locale } from '@/lib/i18n/types';
import { fill, type FairnessCopy } from './copy';
import { showDate } from './dates';
import { planSpread } from './model';

function rotaSummary({
  preview,
  shifts,
  pending,
  onApply,
  locale,
  t,
}: {
  preview: RotaPreviewDto;
  shifts: ShiftDto[];
  pending: boolean;
  onApply: () => void;
  locale: Locale;
  t: FairnessCopy;
}) {
  const { plan, employees, excluded } = preview;
  const names = new Map(employees.map(({ id, name }) => [id, name]));
  const gap = planSpread(preview);
  const used = shifts.filter(({ id }) =>
    plan.weeks.some(
      (week) =>
        week.assignments.some(({ shiftId }) => shiftId === id) ||
        week.missing.some(({ shiftId }) => shiftId === id),
    ),
  );
  const anyone = plan.weeks.some(({ assignments }) => assignments.length > 0);
  return { t, gap, used, plan, locale, names, excluded, pending, anyone, onApply };
}

export function RotaResult(props: Parameters<typeof rotaSummary>[0]) {
  const model = rotaSummary(props);
  const { t, gap, used, plan, locale, names, excluded, pending, anyone, onApply } = model;
  return (
    <section className="rota-result" aria-live="polite">
      <h3>{t.result}</h3>
      <p className="rota-gap">
        <span>
          {t.before} <strong>{fill(t.gap, { n: gap.before })}</strong>
        </span>
        <span>
          {t.after} <strong>{fill(t.gap, { n: gap.after })}</strong>
        </span>
      </p>
      <div className="rota-scroll" tabIndex={0} role="region" aria-label={t.plan}>
        <table>
          <thead>
            <tr>
              <th scope="col">{t.weeks}</th>
              {used.map((shift) => (
                <th key={shift.id} scope="col">
                  {shift.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {plan.weeks.map((week) => (
              <tr key={week.from}>
                <th scope="row">{fill(t.week, { date: showDate(week.from, locale) })}</th>
                {used.map((shift) => {
                  const missing = week.missing.find(({ shiftId }) => shiftId === shift.id);
                  return (
                    <td key={shift.id}>
                      {week.assignments
                        .filter(({ shiftId }) => shiftId === shift.id)
                        .map(({ employeeId }) => (
                          <span key={employeeId} className="rota-person">
                            {names.get(employeeId)}
                          </span>
                        ))}
                      {missing ? (
                        <span className="rota-missing">{fill(t.missing, { n: missing.staff })}</span>
                      ) : null}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>{t.rules}</p>
      <p>{t.others}</p>
      {excluded.length > 0 ? (
        <p>
          {t.excluded} {excluded.map(({ name }) => name).join(' · ')}
        </p>
      ) : null}
      <Button variant="primary" loading={pending} disabled={!anyone} onClick={onApply}>
        {t.apply}
      </Button>
    </section>
  );
}
