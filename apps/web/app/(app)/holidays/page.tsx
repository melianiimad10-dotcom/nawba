import type { HolidayDto } from '@nawba/shared';
import { PageHeader } from '@/components/ui/page-header';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel';
import { apiFetch } from '@/lib/api';
import { getI18n } from '@/lib/i18n/server';
import { getSessionToken, requireUser } from '@/lib/session';
import { holidaysCopy } from './copy';
import { HolidayForm, HolidayProposal } from './holiday-forms';
import { HolidayList } from './holiday-list';
import { canManageHolidays, chosenYear, missingFixedDays, yearChoices } from './model';
import { YearPicker } from './year-picker';
import './holidays.css';

/** Public holidays of the company. Everyone reads, administrators and HR write. */
export default async function HolidaysPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  const [user, token, { locale }, query] = await Promise.all([
    requireUser(),
    getSessionToken(),
    getI18n(),
    searchParams,
  ]);
  const t = holidaysCopy[locale];
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: user.timezone }).format(
    new Date(),
  );
  const year = chosenYear(query.year, today);
  const holidays = await apiFetch<HolidayDto[]>(`/api/holidays?year=${year}`, {}, token).catch(
    () => null,
  );
  const manages = canManageHolidays(user);
  return (
    <div className="stack">
      <PageHeader title={t.title} description={t.subtitle} />
      <YearPicker years={yearChoices(year, today)} current={year} label={t.year} />
      {holidays ? (
        <>
          <HolidayList
            key={`list-${year}`}
            {...{ holidays, year, today, manages, locale, t }}
          />
          {manages ? (
            <>
              <HolidayProposal
                key={`proposal-${year}`}
                missing={missingFixedDays(year, holidays, locale)}
                {...{ year, locale, t }}
              />
              <HolidayForm key={`form-${year}`} year={year} t={t} />
            </>
          ) : null}
        </>
      ) : (
        <p className="alert alert-danger" role="alert">
          {t.load}
        </p>
      )}
      <Panel>
        <PanelHeader title={t.rules} />
        <PanelBody>
          <ul className="holiday-rules">
            {[t.ruleWork, t.ruleNight, t.ruleFair, t.rulePay, t.ruleLimit].map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </PanelBody>
      </Panel>
    </div>
  );
}
