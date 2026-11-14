import type { ReactNode } from 'react';
import { PageHeader } from '@/components/ui/page-header';
import type { Locale } from '@/lib/i18n/locales';

interface WorkdayHeaderProps {
  title: string;
  eyebrow: string;
  description: ReactNode;
  meta?: ReactNode;
  actions: ReactNode;
  date?: string;
  locale: Locale;
}

function DeskCalendar({ date, locale }: { date: string; locale: Locale }) {
  // The API supplies a calendar date in the organization's timezone.
  // Format that date unchanged, including for browsers in other timezones.
  const value = new Date(`${date}T12:00:00Z`);
  const calendarLocale = locale === 'ar' ? 'ar-DZ-u-nu-latn' : locale;
  const formatter = new Intl.DateTimeFormat(calendarLocale, {
    timeZone: 'UTC', calendar: 'gregory', dateStyle: 'full',
  });
  const parts = formatter.formatToParts(value);
  const part = (type: 'month' | 'weekday' | 'day') =>
    parts.find((item) => item.type === type)?.value;

  return (
    <div className="desk-calendar" role="img" aria-label={formatter.format(value)}>
      <div className="desk-calendar-model" aria-hidden="true">
        <div className="desk-calendar-cover" />
        <div className="desk-calendar-pages" />
        <div className="desk-calendar-face">
          <span className="desk-calendar-month">{part('month')}</span>
          <span className="desk-calendar-day">{part('day')}</span>
          <span className="desk-calendar-weekday">{part('weekday')}</span>
        </div>
        <i className="desk-calendar-ring" />
        <i className="desk-calendar-ring" />
      </div>
    </div>
  );
}

export function WorkdayHeader({
  title, eyebrow, description, meta, actions, date, locale,
}: WorkdayHeaderProps) {
  return (
    <div className="workday-hero">
      <PageHeader
        title={title}
        eyebrow={eyebrow}
        description={description}
        meta={meta}
        actions={actions}
      />
      {date && <DeskCalendar key={date} date={date} locale={locale} />}
    </div>
  );
}
