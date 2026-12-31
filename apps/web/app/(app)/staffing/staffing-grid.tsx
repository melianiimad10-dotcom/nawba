import type { StaffingCell, StaffingDto } from '@nawba/shared';
import { Badge } from '@/components/ui/badge';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel';
import type { Locale } from '@/lib/i18n/types';
import { fill } from '../fairness/copy';
import type { StaffingCopy } from './copy';
import { CELL_TONES, cellState, clock, showDay } from './model';

/** One row for each day, one column for each shift. Words carry the state. */
export function StaffingGrid({
  result,
  locale,
  t,
}: {
  result: StaffingDto;
  locale: Locale;
  t: StaffingCopy;
}) {
  const holidays = new Map(result.holidays.map(({ date, name }) => [date, name]));
  const cells = new Map(result.cells.map((cell) => [`${cell.date} ${cell.shiftId}`, cell]));
  return (
    <Panel>
      <PanelHeader title={t.grid} description={t.gridHint} />
      <PanelBody>
        {result.shifts.length === 0 ? (
          <p>{t.noShift}</p>
        ) : (
          <div className="staffing-scroll" tabIndex={0} role="region" aria-label={t.grid}>
            <table>
              <thead>
                <tr>
                  <th scope="col">{t.day}</th>
                  {result.shifts.map(({ id, name, startMinute, endMinute }) => (
                    <th key={id} scope="col">
                      <bdi>{name}</bdi>
                      <small>
                        <span dir="ltr">
                          {clock(startMinute)}–{clock(endMinute)}
                        </span>
                      </small>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.dates.map((date) => (
                  <tr key={date}>
                    <th scope="row">
                      {showDay(date, locale)}
                      {holidays.has(date) ? (
                        <small>
                          {t.holiday} · <bdi>{holidays.get(date)}</bdi>
                        </small>
                      ) : null}
                    </th>
                    {result.shifts.map(({ id }) => {
                      const cell = cells.get(`${date} ${id}`);
                      return (
                        <td key={id} data-short={cell && cell.missing > 0 ? '' : undefined}>
                          {cell ? (
                            <CellFigures cell={cell} holiday={holidays.has(date)} t={t} />
                          ) : (
                            <span className="staffing-off">{t.off}</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </PanelBody>
    </Panel>
  );
}

function CellFigures({
  cell,
  holiday,
  t,
}: {
  cell: StaffingCell;
  holiday: boolean;
  t: StaffingCopy;
}) {
  const state = cellState(cell, holiday);
  const figures = [
    [t.planned, cell.planned],
    [t.present, cell.present],
    [t.minimum, cell.minimum],
  ] as const;
  return (
    <>
      <Badge tone={CELL_TONES[state]}>{fill(t[state], { n: cell.missing })}</Badge>
      <dl>
        {figures.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {cell.onLeave > 0 ? <small>{fill(t.onLeave, { n: cell.onLeave })}</small> : null}
      {cell.absent > 0 ? <small>{fill(t.away, { n: cell.absent })}</small> : null}
    </>
  );
}
