import type { OrganizationKind } from '@nawba/shared';
import type { Locale } from './i18n/locales';

export interface Words {
  /** The kind itself, as offered in the settings. */
  kind: string;
  person: string;
  people: string;
  /** A department: class, team, kitchen, workshop. */
  group: string;
  groups: string;
  place: string;
  places: string;
}

const w = (kind: string, person: string, people: string, group: string, groups: string, place: string, places: string): Words => ({ kind, person, people, group, groups, place, places });

/** What each kind of establishment calls the same things. */
export const WORDS: Record<OrganizationKind, Record<Locale, Words>> = {
  company: {
    fr: w('Entreprise', 'employé', 'employés', 'service', 'services', 'agence', 'agences'),
    en: w('Company', 'employee', 'employees', 'department', 'departments', 'branch', 'branches'),
    ar: w('شركة', 'موظف', 'الموظفون', 'مصلحة', 'المصالح', 'فرع', 'الفروع'),
  },
  school: {
    fr: w('École', 'élève', 'élèves', 'classe', 'classes', 'établissement', 'établissements'),
    en: w('School', 'student', 'students', 'class', 'classes', 'school', 'schools'),
    ar: w('مدرسة', 'تلميذ', 'التلاميذ', 'قسم', 'الأقسام', 'مؤسسة', 'المؤسسات'),
  },
  restaurant: {
    fr: w('Restaurant', 'équipier', 'équipiers', 'équipe', 'équipes', 'restaurant', 'restaurants'),
    en: w('Restaurant', 'team member', 'team members', 'team', 'teams', 'restaurant', 'restaurants'),
    ar: w('مطعم', 'عامل', 'العمال', 'فريق', 'الفرق', 'مطعم', 'المطاعم'),
  },
  factory: {
    fr: w('Usine', 'ouvrier', 'ouvriers', 'atelier', 'ateliers', 'site', 'sites'),
    en: w('Factory', 'worker', 'workers', 'workshop', 'workshops', 'site', 'sites'),
    ar: w('مصنع', 'عامل', 'العمال', 'ورشة', 'الورشات', 'موقع', 'المواقع'),
  },
};

/** Students are not paid, filmed or put on night shifts. */
export const HIDDEN_PAGES: Record<OrganizationKind, ReadonlySet<string>> = {
  company: new Set(),
  school: new Set([
    '/payroll',
    '/cameras',
    '/cameras/register',
    '/fairness',
    '/swaps',
    '/staffing',
    '/hr',
  ]),
  restaurant: new Set(),
  factory: new Set(),
};

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Menu labels that change with the kind; null keeps the usual one. */
export function navLabel(href: string, kind: OrganizationKind, locale: Locale): string | null {
  if (kind === 'company') return null;
  const words = WORDS[kind][locale];
  if (href === '/employees') return capital(words.people);
  if (href === '/branches') return capital(words.places);
  return null;
}
