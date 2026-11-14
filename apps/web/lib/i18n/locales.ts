export const LOCALE_COOKIE = 'workforce_locale';

export const locales = ['ar', 'fr', 'en'] as const;

export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = 'ar';

export const localeLabels: Record<Locale, string> = {
  ar: 'العربية',
  fr: 'Français',
  en: 'English',
};

export function isLocale(value: string | undefined): value is Locale {
  return (
    value !== undefined &&
    (locales as readonly string[]).includes(value)
  );
}

export function localeDirection(locale: Locale): 'rtl' | 'ltr' {
  return locale === 'ar' ? 'rtl' : 'ltr';
}
