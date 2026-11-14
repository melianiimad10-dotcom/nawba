import type { Locale } from '../locales';
import { ar, type Messages } from './ar';
import { en } from './en';
import { fr } from './fr';

export const messagesByLocale: Record<Locale, Messages> = {
  ar,
  fr,
  en,
};

export function getMessages(locale: Locale): Messages {
  return messagesByLocale[locale] ?? ar;
}

export type { Messages };
