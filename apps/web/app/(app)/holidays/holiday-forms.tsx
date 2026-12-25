'use client';

import type { AddHolidaysInput } from '@nawba/shared';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { FormFeedback } from '@/components/ui/form-feedback';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel';
import type { Locale } from '@/lib/i18n/types';
import { fill } from '../fairness/copy';
import type { HolidaysCopy } from './copy';
import { holidayDate } from './model';
import { addHolidays } from './request';

type Day = AddHolidaysInput['days'][number];
const REASONS: Record<number, 'exists' | 'invalid' | 'denied'> = {
  400: 'invalid',
  403: 'denied',
  409: 'exists',
};

/** Sends days, then says what was saved and what does not change. */
function useAddDays(t: HolidaysCopy) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function add(days: Day[]): Promise<boolean> {
    setPending(true);
    setError(null);
    setSuccess(null);
    const result = await addHolidays({ days });
    setPending(false);
    router.refresh();
    if (!('data' in result)) {
      setError(t[REASONS[result.status] ?? 'failed']);
      return false;
    }
    const { added, issuedMonths } = result.data;
    const saved = fill(t.added, { n: added.length });
    const issued = fill(t.issued, { months: issuedMonths.join(', ') });
    setSuccess(issuedMonths.length > 0 ? `${saved} ${issued}` : saved);
    return true;
  }
  return { add, pending, feedback: <FormFeedback error={error} success={success} /> };
}

/** Fixed legal days: shown first, saved only once confirmed. */
export function HolidayProposal({
  missing,
  year,
  locale,
  t,
}: {
  missing: Day[];
  year: number;
  locale: Locale;
  t: HolidaysCopy;
}) {
  const { add, pending, feedback } = useAddDays(t);
  const [shown, setShown] = useState(false);
  const [refused, setRefused] = useState<string[]>([]);
  const chosen = missing.filter(({ date }) => !refused.includes(date));

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pending && (await add(chosen))) setShown(false);
  }

  return (
    <Panel>
      <PanelHeader title={t.propose} description={t.proposeHint} />
      <PanelBody>
        {missing.length === 0 ? <p>{fill(t.complete, { year })}</p> : null}
        {missing.length > 0 && !shown ? (
          <Button onClick={() => setShown(true)}>{fill(t.show, { year })}</Button>
        ) : null}
        {missing.length > 0 && shown ? (
          <form className="holiday-proposal" onSubmit={save}>
            {missing.map(({ date, name }) => (
              <label key={date}>
                <input
                  type="checkbox"
                  checked={!refused.includes(date)}
                  onChange={({ target }) =>
                    setRefused(
                      target.checked
                        ? refused.filter((item) => item !== date)
                        : [...refused, date],
                    )
                  }
                />
                <span>
                  <strong>{name}</strong>
                  <time dateTime={date}>{holidayDate(date, locale)}</time>
                </span>
              </label>
            ))}
            <Button
              type="submit"
              variant="primary"
              loading={pending}
              disabled={chosen.length === 0}
            >
              {t.confirmAdd}
            </Button>
          </form>
        ) : null}
        {feedback}
      </PanelBody>
    </Panel>
  );
}

/** One day typed by hand, such as a religious holiday once announced. */
export function HolidayForm({ year, t }: { year: number; t: HolidaysCopy }) {
  const { add, pending, feedback } = useAddDays(t);
  const [date, setDate] = useState('');
  const [name, setName] = useState('');

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !(await add([{ date, name }]))) return;
    setDate('');
    setName('');
  }

  return (
    <Panel>
      <PanelHeader title={t.form} description={t.moon} />
      <PanelBody>
        <form className="holiday-form" onSubmit={save}>
          <Field id="holiday-date" label={t.date}>
            {(props) => (
              <input
                {...props}
                type="date"
                required
                min={`${year}-01-01`}
                max={`${year}-12-31`}
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            )}
          </Field>
          <Field id="holiday-name" label={t.name}>
            {(props) => (
              <input
                {...props}
                required
                dir="auto"
                minLength={2}
                maxLength={80}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            )}
          </Field>
          <Button type="submit" variant="primary" loading={pending}>
            {t.add}
          </Button>
        </form>
        {feedback}
      </PanelBody>
    </Panel>
  );
}
