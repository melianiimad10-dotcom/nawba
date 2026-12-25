import type { Locale } from '@/lib/i18n/types';
import { ar } from './copy.ar';
import { en } from './copy.en';
import { fr } from './copy.fr';

export type AlertsCopy = typeof fr;
export const alertsCopy: Record<Locale, AlertsCopy> = { fr, en, ar };
