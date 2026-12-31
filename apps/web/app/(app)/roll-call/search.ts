import type { RollCallPerson } from '@nawba/shared';
import type { RollView } from './model';

/** Arabic-Indic (U+0660–0669) and Eastern Arabic-Indic (U+06F0–06F9) digits. */
const ARABIC_DIGITS = /[٠-٩۰-۹]/g;
/** Accents, harakat, shadda, hamza marks and dagger alef once decomposed. */
const MARKS = /\p{M}/gu;
/** Tatweel only stretches a word. */
const TATWEEL = /ـ/g;

/** Both ranges end in 0–9 on their last hexadecimal digit. */
const westernDigit = (digit: string) => String(digit.charCodeAt(0) & 0x0f);

/** "Éloïse", "ELOISE" and "eloise" become one text; "أَحْمَد" matches "احمد", "١٢" matches "12". */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(MARKS, '')
    .replace(TATWEEL, '')
    .replace(ARABIC_DIGITS, westernDigit)
    .toLowerCase();
}

const wordsOf = (query: string) => normalize(query).split(/\s+/).filter(Boolean);

/**
 * The same view, keeping only the people whose name or number contains every
 * word typed. The totals stay those of the group; a blank query changes nothing.
 */
export function searchRoll(view: RollView, query: string): RollView {
  const words = wordsOf(query);
  if (words.length === 0) return view;
  const matches = ({ name, number }: RollCallPerson) => {
    const text = `${normalize(name)} ${normalize(number)}`;
    return words.every((word) => text.includes(word));
  };
  return {
    totals: view.totals,
    missing: view.missing.filter(matches),
    here: view.here.filter(matches),
    waiting: view.waiting.filter(matches),
    others: view.others.filter(matches),
  };
}
