import { sha256, toHex } from '@nawba/shared/dist/witness';

/** One line of the example notebook. The people are invented. */
export interface Line {
  name: string;
  time: string;
}

export const EXAMPLE: readonly Line[] = [
  { name: 'Amine', time: '07:58' },
  { name: 'Sara', time: '08:00' },
  { name: 'Lina', time: '08:04' },
  { name: 'Yacine', time: '08:11' },
];

const CODE_LENGTH = 4;

/** The real register uses the whole digest. Four signs are enough to see the idea. */
function codeOf(previous: string, { name, time }: Line): string {
  const text = new TextEncoder().encode(`${previous}|${name}|${time}`);
  return toHex(sha256(text)).slice(0, CODE_LENGTH).toUpperCase();
}

/** Each code is made from its line and the code before it. */
export function codesOf(lines: readonly Line[]): string[] {
  const codes: string[] = [];
  for (const line of lines) codes.push(codeOf(codes.at(-1) ?? '', line));
  return codes;
}

export type Situation = 'intact' | 'changed' | 'rewritten';

/** What a reader can tell from the notebook and from the code kept on a phone. */
export function situationOf(
  lines: readonly Line[],
  written: readonly string[],
  kept: string,
): { situation: Situation; firstWrong: number } {
  const firstWrong = codesOf(lines).findIndex((code, index) => code !== written[index]);
  if (firstWrong >= 0) return { situation: 'changed', firstWrong };
  return { situation: written.at(-1) === kept ? 'intact' : 'rewritten', firstWrong };
}
