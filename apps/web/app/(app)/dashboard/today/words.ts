import type { OrganizationKind } from '@nawba/shared';
import type { Locale } from '@/lib/i18n/locales';
import { WORDS } from '@/lib/vocabulary';

type Forms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
export type Phase = 'today' | 'past';

/** The form that a language uses with this number. */
export function plural(locale: Locale, count: number, forms: Forms): string {
  return forms[new Intl.PluralRules(locale).select(count)] ?? forms.other;
}

const arabicPeople = (one: string, two: string, few: string, many: string): Forms => ({
  one,
  two,
  few,
  many,
  other: one,
});
const ARABIC_WORKER = arabicPeople('عامل', 'عاملان', 'عمال', 'عاملًا');
/** Arabic nouns after a number: vocabulary.ts only has the menu forms. */
const ARABIC_PEOPLE: Record<OrganizationKind, Forms> = {
  company: arabicPeople('موظف', 'موظفان', 'موظفين', 'موظفًا'),
  school: arabicPeople('تلميذ', 'تلميذان', 'تلاميذ', 'تلميذًا'),
  restaurant: ARABIC_WORKER,
  factory: ARABIC_WORKER,
};

/** An Arabic verb or adjective: singular (also for 0), dual, plural. */
const arabic = (one: string, two: string, other: string): Forms => ({
  zero: one,
  one,
  two,
  other,
});

type Predicate = 'here' | 'missing' | 'late';
const PREDICATES: Record<Phase, Record<Predicate, Record<Locale, Forms>>> = {
  today: {
    here: {
      fr: { one: 'est là', other: 'sont là' },
      en: { one: 'is here', other: 'are here' },
      ar: arabic('حاضر', 'حاضران', 'حاضرون'),
    },
    missing: {
      fr: { one: 'attendu n’est pas arrivé', other: 'attendus ne sont pas arrivés' },
      en: { one: 'has not arrived', other: 'have not arrived' },
      ar: arabic('لم يصل بعد', 'لم يصلا بعد', 'لم يصلوا بعد'),
    },
    late: {
      fr: { one: 'est arrivé en retard', other: 'sont arrivés en retard' },
      en: { other: 'arrived late' },
      ar: arabic('وصل متأخرًا', 'وصلا متأخرين', 'وصلوا متأخرين'),
    },
  },
  past: {
    here: {
      fr: { one: 'est venu', other: 'sont venus' },
      en: { other: 'came' },
      ar: arabic('حضر', 'حضرا', 'حضروا'),
    },
    missing: {
      fr: { one: 'attendu n’est pas venu', other: 'attendus ne sont pas venus' },
      en: { other: 'did not come' },
      ar: arabic('لم يحضر', 'لم يحضرا', 'لم يحضروا'),
    },
    late: {
      fr: { one: 'est arrivé en retard', other: 'sont arrivés en retard' },
      en: { other: 'arrived late' },
      ar: arabic('وصل متأخرًا', 'وصلا متأخرين', 'وصلوا متأخرين'),
    },
  },
};

/** « élèves sont là »: the words that follow the number. */
export function peopleSentence(
  predicate: Predicate,
  count: number,
  { phase, kind, locale }: { phase: Phase; kind: OrganizationKind; locale: Locale },
): string {
  const words = WORDS[kind][locale];
  const nouns = locale === 'ar' ? ARABIC_PEOPLE[kind] : { one: words.person, other: words.people };
  return `${plural(locale, count, nouns)} ${plural(locale, count, PREDICATES[phase][predicate][locale])}`;
}

const DECISIONS: Record<Locale, Forms> = {
  fr: { one: 'demande attend votre décision', other: 'demandes attendent votre décision' },
  en: { one: 'request waits for your decision', other: 'requests wait for your decision' },
  ar: {
    one: 'طلب ينتظر قرارك',
    two: 'طلبان ينتظران قرارك',
    few: 'طلبات تنتظر قرارك',
    many: 'طلبًا ينتظر قرارك',
    other: 'طلب ينتظر قرارك',
  },
};

/** « demandes attendent votre décision », after the number. */
export const decisionSentence = (count: number, locale: Locale): string =>
  plural(locale, count, DECISIONS[locale]);

/** « et 4 autres », after a list of names. */
export function othersSentence(count: number, locale: Locale): string {
  if (locale === 'fr') return `et ${count} ${count === 1 ? 'autre' : 'autres'}`;
  if (locale === 'en') return `and ${count} ${count === 1 ? 'other' : 'others'}`;
  return plural('ar', count, { one: 'وواحد آخر', two: 'واثنان آخران', other: `و${count} آخرون` });
}
