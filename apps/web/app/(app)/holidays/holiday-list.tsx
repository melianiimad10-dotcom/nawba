'use client';

import type { HolidayDto } from '@nawba/shared';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { FormFeedback } from '@/components/ui/form-feedback';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel';
import type { Locale } from '@/lib/i18n/types';
import { fill } from '../fairness/copy';
import type { HolidaysCopy } from './copy';
import { holidayDate, holidayName } from './model';
import { removeHoliday } from './request';

const NOT_FOUND = 404;
const CONFLICT = 409;
const FORBIDDEN = 403;

/** The days of one year. Removing one takes a second, explained step. */
function useHolidayListState({
  holidays,
  year,
  today,
  manages,
  locale,
  t,
}: {
  holidays: HolidayDto[];
  year: number;
  today: string;
  manages: boolean;
  locale: Locale;
  t: HolidaysCopy;
}) {
  const router = useRouter();
  const [asked, setAsked] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  function ask(id: string | null) {
    setAsked(id);
    setError(null);
    setSuccess(null);
  }

  async function remove(holiday: HolidayDto) {
    setPending(true);
    const result = await removeHoliday(holiday.id);
    setPending(false);
    ask(null);
    if ('data' in result) {
      setSuccess(fill(t.removed, { name: holidayName(holiday, locale) }));
    } else {
      const reasons: Record<number, string> = {
        [CONFLICT]: t.locked,
        [NOT_FOUND]: t.gone,
        [FORBIDDEN]: t.denied,
      };
      setError(reasons[result.status] ?? t.failed);
    }
    router.refresh();
  }

  return { t, year, holidays, locale, manages, asked, pending, ask, today, remove, error, success };
}

export function HolidayList(props: Parameters<typeof useHolidayListState>[0]) {
  const model = useHolidayListState(props);
  const { t, year, holidays, locale, manages, asked, pending, ask, today, remove, error, success } = model;
  return (
    <Panel>
      <PanelHeader title={fill(t.list, { year })} description={fill(t.count, { n: holidays.length })} />
      <PanelBody>
        {holidays.length === 0 ? <EmptyState title={t.empty} /> : null}
        <ul className="holiday-list">
          {holidays.map((holiday) => {
            const name = holidayName(holiday, locale);
            return (
              <li key={holiday.id}>
                <div>
                  <strong dir="auto">{name}</strong>
                  <time dateTime={holiday.date}>{holidayDate(holiday.date, locale)}</time>
                </div>
                {manages && asked !== holiday.id ? (
                  <Button
                    size="sm"
                    disabled={pending}
                    aria-label={fill(t.removeLabel, { name })}
                    onClick={() => ask(holiday.id)}
                  >
                    {t.remove}
                  </Button>
                ) : null}
                {asked === holiday.id ? (
                  <div className="holiday-confirm">
                    <p role="status">{holiday.date <= today ? t.removePast : t.removeFuture}</p>
                    <Button variant="danger" loading={pending} onClick={() => remove(holiday)}>
                      {t.confirmRemove}
                    </Button>
                    <Button autoFocus disabled={pending} onClick={() => ask(null)}>
                      {t.keep}
                    </Button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
        <FormFeedback error={error} success={success} />
      </PanelBody>
    </Panel>
  );
}
