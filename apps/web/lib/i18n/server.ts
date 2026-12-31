import { cache } from 'react';
import { cookies } from 'next/headers';
import { defaultLocale, isLocale, LOCALE_COOKIE, localeDirection, type Locale } from './locales';
import { getMessages, type Messages } from './messages';

/**
 * Treat the language cookie as untrusted input. Old or unsupported
 * values fall back to the default language before dictionary lookup.
 */
export async function getLocale(): Promise<Locale> {
  const store = await cookies();
  const value = store.get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : defaultLocale;
}

/**
 * Resolve direction and messages from one locale to keep the server
 * markup and the client language selector consistent.
 */
async function resolveI18n(): Promise<{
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

// Share only within this server render. Locale cookies belong to the request.
export const getI18n = cache(resolveI18n);
