'use client';

import {
  addRotaDays,
  STAFFING_MAX_DAYS,
  STAFFING_MAX_DAYS_AHEAD,
  type FairnessRow,
  type ShiftDto,
  type StaffingDto,
} from '@nawba/shared';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { FormFeedback } from '@/components/ui/form-feedback';
import { Panel, PanelBody } from '@/components/ui/panel';
import type { Locale } from '@/lib/i18n/types';
import { AbsentPicker } from './absent-picker';
import type { StaffingCopy } from './copy';
import { clock, toRequest, type StaffingValues } from './model';
import { StaffingGaps } from './staffing-gaps';
import { StaffingGrid } from './staffing-grid';

const SERVER_ERROR = 500;
const FIRST_DAYS = 7;

interface FormProps {
  branchId: string;
  people: FairnessRow[];
  shifts: ShiftDto[];
  today: string;
  locale: Locale;
  t: StaffingCopy;
}

/** The question, then the answer. The server reads and checks everything again. */
export function StaffingForm({ branchId, people, shifts, today, locale, t }: FormProps) {
  const [values, setValues] = useState<StaffingValues>({
    branchId,
    from: today,
    days: FIRST_DAYS,
    absentIds: [],
    minimums: {},
    staffHolidays: false,
  });
  const [result, setResult] = useState<StaffingDto | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** An answer is only shown beside the values it was made from. */
  function change(next: Partial<StaffingValues>) {
    setValues((current) => ({ ...current, ...next }));
    setResult(null);
  }

  async function simulate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch('/api/staffing/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(toRequest(values)),
      });
      if (response.ok) setResult((await response.json()) as StaffingDto);
      else setError(response.status < SERVER_ERROR ? t.invalid : t.failed);
    } catch {
      setError(t.failed);
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Panel>
        <PanelBody>
          <form onSubmit={simulate}>
            {/* Values cannot change while the answer to them is on its way. */}
            <fieldset className="staffing-form" disabled={pending}>
              <PeriodFields values={values} change={change} today={today} t={t} />
              <AbsentPicker
                people={people}
                chosen={values.absentIds}
                onChange={(absentIds) => change({ absentIds })}
                t={t}
              />
              <MinimumFields values={values} change={change} shifts={shifts} t={t} />
              <Button type="submit" variant="primary" loading={pending}>
                {t.simulate}
              </Button>
            </fieldset>
          </form>
          <FormFeedback error={error} />
        </PanelBody>
      </Panel>
      <div className="stack" aria-live="polite">
        {result ? (
          <>
            <StaffingGrid result={result} locale={locale} t={t} />
            <StaffingGaps result={result} branchId={branchId} locale={locale} t={t} />
          </>
        ) : null}
      </div>
    </>
  );
}

interface FieldsProps {
  values: StaffingValues;
  change: (next: Partial<StaffingValues>) => void;
  t: StaffingCopy;
}

function PeriodFields({ values, change, today, t }: FieldsProps & { today: string }) {
  return (
    <div className="staffing-row">
      <Field id="staffing-from" label={t.from}>
        {(props) => (
          <input
            {...props}
            type="date"
            required
            min={today}
            max={addRotaDays(today, STAFFING_MAX_DAYS_AHEAD)}
            value={values.from}
            onChange={(event) => change({ from: event.target.value })}
          />
        )}
      </Field>
      <Field id="staffing-days" label={t.days}>
        {(props) => (
          <input
            {...props}
            type="number"
            required
            min={1}
            max={STAFFING_MAX_DAYS}
            value={values.days || ''}
            onChange={(event) => change({ days: Number(event.target.value) })}
          />
        )}
      </Field>
      <Field id="staffing-holidays" label={t.holidays} hint={t.holidaysHint}>
        {(props) => (
          <input
            {...props}
            type="checkbox"
            checked={values.staffHolidays}
            onChange={(event) => change({ staffHolidays: event.target.checked })}
          />
        )}
      </Field>
    </div>
  );
}

function MinimumFields({ values, change, shifts, t }: FieldsProps & { shifts: ShiftDto[] }) {
  if (shifts.length === 0) return null;
  return (
    <fieldset className="staffing-minimums" aria-describedby="staffing-minimums-hint">
      <legend>{t.minimums}</legend>
      <p id="staffing-minimums-hint">{t.minimumsHint}</p>
      <div className="staffing-row">
        {shifts.map(({ id, name, startMinute, endMinute }) => (
          <Field
            key={id}
            id={`staffing-${id}`}
            label={
              <>
                <bdi>{name}</bdi>{' '}
                <span dir="ltr">
                  {clock(startMinute)}–{clock(endMinute)}
                </span>
              </>
            }
          >
            {(props) => (
              <input
                {...props}
                type="number"
                min={0}
                max={50}
                value={values.minimums[id] ?? ''}
                onChange={(event) =>
                  change({ minimums: { ...values.minimums, [id]: event.target.value } })
                }
              />
            )}
          </Field>
        ))}
      </div>
    </fieldset>
  );
}
