import type {
  OrganizationKind,
  RollCallDto,
  RollCallGroup,
  RollCallPerson,
} from '@nawba/shared';
import { formatTime } from '@/lib/format';
import type { Locale } from '@/lib/i18n/locales';
import { WORDS } from '@/lib/vocabulary';
import { toCsv } from '../my-data/model';
import type { RollCallCopy } from './copy';

/** The API accepts at most this many people at once. */
export const MARK_LIMIT = 200;
/** People without a group are shown together. */
export const NO_GROUP = 'none';

export interface Timetable {
  unplanned: { groupId: string | null; people: number }[];
  shifts: { id: string; name: string; startMinute: number; endMinute: number }[];
}

export type Totals = RollCallDto['totals'];
export interface Chip extends Totals {
  key: string;
  name: string | null;
  branchName: string;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Labels that change with the kind: "Sans classe", "Ensemble des agences". */
export function placeLabels(kind: OrganizationKind, locale: Locale, t: RollCallCopy) {
  const { group, groups, place, places } = WORDS[kind][locale];
  return {
    group: capital(group),
    groups: capital(groups),
    place: capital(place),
    noGroup: t.noGroup.replace('{group}', group),
    everywhere: t.everywhere.replace('{places}', places),
  };
}

export const groupKey = (id: string | null) => id ?? NO_GROUP;

/** One chip per group, with a single one for people without a group. */
export function chipsOf(groups: RollCallGroup[]): Chip[] {
  const chips = new Map<string, Chip>();
  for (const group of groups) {
    const key = groupKey(group.id);
    const known = chips.get(key);
    chips.set(key, {
      key,
      name: group.name,
      branchName: known ? '' : group.branchName,
      expected: (known?.expected ?? 0) + group.expected,
      present: (known?.present ?? 0) + group.present,
      late: (known?.late ?? 0) + group.late,
      missing: (known?.missing ?? 0) + group.missing,
    });
  }
  return [...chips.values()];
}

export interface RollView {
  totals: Totals;
  missing: RollCallPerson[];
  here: RollCallPerson[];
  waiting: RollCallPerson[];
  /** On leave, or not expected that day. */
  others: RollCallPerson[];
}

const cameIn = ({ state }: RollCallPerson) => state === 'present' || state === 'late';

/**
 * What the page shows for one group, or for everybody. The person whose reason
 * is being written stays in the list even if they arrive meanwhile.
 */
export function viewOf(roll: RollCallDto, group: string | null, editing: string | null): RollView {
  const chip = group ? chipsOf(roll.groups).find(({ key }) => key === group) : null;
  const people = group
    ? roll.people.filter(({ groupId }) => groupKey(groupId) === group)
    : roll.people;
  return {
    totals: chip ?? roll.totals,
    missing: people.filter(({ id, state }) => state === 'missing' || id === editing),
    here: people.filter(cameIn),
    waiting: people.filter(({ state }) => state === 'waiting'),
    others: people.filter(({ state }) => state === 'on_leave' || state === 'off'),
  };
}

/** "All present" leaves out those whose absence is already written down. */
export const presumedPresent = (people: RollCallPerson[]) =>
  people.filter(({ state, absence }) => state === 'missing' && absence === null);

/** Counted forms: one, two, 3 to 10, 11 to 99, round hundreds. */
const ARABIC: Record<OrganizationKind, [string, string, string, string, string]> = {
  company: ['موظف واحد', 'موظفان', 'موظفين', 'موظفًا', 'موظف'],
  school: ['تلميذ واحد', 'تلميذان', 'تلاميذ', 'تلميذًا', 'تلميذ'],
  restaurant: ['عامل واحد', 'عاملان', 'عمال', 'عاملًا', 'عامل'],
  factory: ['عامل واحد', 'عاملان', 'عمال', 'عاملًا', 'عامل'],
};
const arabicRule = new Intl.PluralRules('ar');

/** "4 élèves", "1 student", "تلميذان". */
export function countPeople(n: number, kind: OrganizationKind, locale: Locale): string {
  if (locale === 'ar') {
    const [one, two, few, many, other] = ARABIC[kind];
    const forms = { one, two, few: `${n} ${few}`, many: `${n} ${many}` };
    const rule = arabicRule.select(n);
    return rule in forms ? forms[rule as keyof typeof forms] : `${n} ${other}`;
  }
  const { person, people } = WORDS[kind][locale];
  const single = locale === 'fr' ? n < 2 : n === 1;
  return `${n} ${single ? person : people}`;
}

/** The sentence at the top: how many are here, then how many are missing. */
export function sentences(
  { expected, present, missing }: Totals,
  kind: OrganizationKind,
  locale: Locale,
  past: boolean,
): [string, string] {
  const people = countPeople(missing, kind, locale);
  if (locale === 'fr') {
    if (expected === 0) return [`Aucun ${WORDS[kind].fr.person} attendu.`, ''];
    const here = `${present} présent${present < 2 ? '' : 's'} sur ${expected}.`;
    if (missing === 0) return [here, past ? 'Personne ne manquait.' : 'Personne ne manque.'];
    return [here, `Il ${past ? 'manquait' : 'manque'} ${people}.`];
  }
  if (locale === 'en') {
    if (expected === 0) return [`No ${WORDS[kind].en.person} expected.`, ''];
    const here = `${present} of ${expected} ${past ? 'came' : 'here'}.`;
    if (missing === 0) return [here, past ? 'Nobody was missing.' : 'Nobody is missing.'];
    const verb = missing === 1 ? (past ? 'was' : 'is') : past ? 'were' : 'are';
    return [here, `${people} ${verb} missing.`];
  }
  if (expected === 0) return ['لا أحد منتظر في هذا اليوم.', ''];
  const here = `الحاضرون: ${present} من ${expected}.`;
  if (missing === 0) return [here, past ? 'لم يغب أحد.' : 'لا أحد غائب.'];
  return [here, `${past ? 'غاب' : 'ينقص'} ${people}.`];
}

/** People without hours, in one group or in the whole place. */
export const unplannedIn = ({ unplanned }: Timetable, group: string | null) =>
  unplanned
    .filter(({ groupId }) => group === null || groupKey(groupId) === group)
    .reduce((sum, { people }) => sum + people, 0);

/** The list as a spreadsheet. The free text of a note is never exported. */
export function rollCallCsv(
  { date, timezone, groups }: RollCallDto,
  people: RollCallPerson[],
  kind: OrganizationKind,
  locale: Locale,
  t: RollCallCopy,
): string {
  const names = new Map(groups.map(({ id, name }) => [id, name]));
  return toCsv([
    [
      t.csv.date,
      capital(WORDS[kind][locale].group),
      t.csv.number,
      t.csv.name,
      t.csv.state,
      t.csv.arrival,
      t.csv.reason,
      t.csv.justified,
    ],
    ...people.map(({ groupId, number, name, state, arrivedAt, absence }) => [
      date,
      names.get(groupId) ?? '',
      number,
      name,
      t.states[state],
      arrivedAt ? formatTime(arrivedAt, timezone, locale) : '',
      absence ? t.reasons[absence.reason] : '',
      absence ? (absence.justified ? t.yes : t.no) : '',
    ]),
  ]);
}
