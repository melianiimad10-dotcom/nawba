'use client';

import { useEffect, useState } from 'react';
import type { Locale } from '@/lib/i18n/locales';

/** Company time. Empty until the browser runs, so the server never guesses. */
export function Clock({ locale, timeZone }: { locale: Locale; timeZone: string }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);
  const time = new Intl.DateTimeFormat('fr-DZ', { timeStyle: 'medium', hourCycle: 'h23', timeZone });
  const date = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-DZ-u-nu-latn' : locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone,
  });
  return (
    <div className="control-clock">
      <time className="ops-number" dir="ltr">
        {now ? time.format(now) : '--:--:--'}
      </time>
      <span>{now ? date.format(now) : ''}</span>
    </div>
  );
}
