import type { SwapDay, SwapDayShift, SwapProblem, SwapSide } from '@nawba/shared';
import type { Locale } from '@/lib/i18n/types';
import type { SwapsCopy } from './copy';
import {
  changesOf,
  hoursOf,
  problemText,
  showDay,
  sidesFor,
  type SwapNames,
} from './model';

function Shift({ shift, t }: { shift: SwapDayShift | null; t: SwapsCopy }) {
  if (!shift) return <>{t.noShift}</>;
  if (!shift.works) return <span className="swap-off">{t.off}</span>;
  return (
    <>
      <span>{shift.name}</span>
      <span className="swap-hours">
        <bdi>{hoursOf(shift)}</bdi>
      </span>
    </>
  );
}

/** One table per person, day by day: before, then after. */
export function SwapDays({
  days,
  names,
  mySide,
  locale,
  t,
}: {
  days: SwapDay[];
  names: SwapNames;
  mySide: SwapSide | null;
  locale: Locale;
  t: SwapsCopy;
}) {
  return (
    <div className="swap-people">
      {sidesFor(mySide).map((side) => (
        <table key={side} className="swap-table">
          <caption>{names[side]}</caption>
          <thead>
            <tr>
              <th scope="col">{t.day}</th>
              <th scope="col">{t.before}</th>
              <th scope="col">{t.after}</th>
            </tr>
          </thead>
          <tbody>
            {changesOf(days, side).map(({ date, before, after }) => (
              <tr key={date}>
                <th scope="row">{showDay(date, locale)}</th>
                <td>
                  <Shift shift={before} t={t} />
                </td>
                <td className="swap-after">
                  <Shift shift={after} t={t} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </div>
  );
}

export function SwapProblems({
  problems,
  names,
  locale,
  t,
}: {
  problems: SwapProblem[];
  names: SwapNames;
  locale: Locale;
  t: SwapsCopy;
}) {
  if (problems.length === 0) return null;
  return (
    <ul className="swap-problems" role="status">
      {problems.map((problem) => (
        <li key={`${problem.kind}-${problem.side}-${problem.date}`}>
          {problemText(problem, names, locale, t)}
        </li>
      ))}
    </ul>
  );
}
