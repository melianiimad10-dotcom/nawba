import { cookies } from 'next/headers';
import {
  defaultLocale,
  isLocale,
  LOCALE_COOKIE,
  localeDirection,
  type Locale,
} from './locales';
import { getMessages, type Messages } from './messages';

export async function getLocale(): Promise<Locale> {
  const store = await cookies();
  const value = store.get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : defaultLocale;
}

export async function getI18n(): Promise<{
  locale: Locale;
  dir: 'rtl' | 'ltr';
  messages: Messages;
}> {
  const locale = await getLocale();
  return {
    locale,
    dir: localeDirection(locale),
    messages: getMessages(locale),
  };
}
