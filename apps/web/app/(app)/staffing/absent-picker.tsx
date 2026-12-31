'use client';

import { STAFFING_MAX_ABSENT, type FairnessRow } from '@nawba/shared';
import { useState } from 'react';
import { fill } from '../fairness/copy';
import type { StaffingCopy } from './copy';
import { matching, toggle } from './model';

export function AbsentPicker({
  people,
  chosen,
  onChange,
  t,
}: {
  people: FairnessRow[];
  chosen: string[];
  onChange: (ids: string[]) => void;
  t: StaffingCopy;
}) {
  const [search, setSearch] = useState('');
  const shown = matching(people, chosen, search);
  const full = chosen.length >= STAFFING_MAX_ABSENT;
  return (
    <fieldset className="staffing-absent" aria-describedby="staffing-absent-hint">
      <legend>{t.absent}</legend>
      <p id="staffing-absent-hint" aria-live="polite">
        {fill(t.absentHint, { n: chosen.length })}
      </p>
      <div className="ui-field">
        <input
          type="search"
          value={search}
          aria-label={t.search}
          placeholder={t.search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            // Enter ends the search, it does not start the simulation.
            if (event.key === 'Enter') event.preventDefault();
          }}
        />
      </div>
      <div className="staffing-people">
        {shown.map(({ employeeId, employeeName, employeeNumber }) => (
          <label key={employeeId}>
            <input
              type="checkbox"
              checked={chosen.includes(employeeId)}
              disabled={full && !chosen.includes(employeeId)}
              onChange={() => onChange(toggle(chosen, employeeId))}
            />
            <span>
              <bdi>{employeeName}</bdi> <small dir="ltr">{employeeNumber}</small>
            </span>
          </label>
        ))}
        {shown.length === 0 ? <p>{t.noMatch}</p> : null}
      </div>
    </fieldset>
  );
}
