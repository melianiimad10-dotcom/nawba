/**
 * Reads a time typed on the discovery page.
 *
 * A phone number pad often has no ":", so "0820" is accepted as well as "08:20".
 * Separators people commonly write are accepted too: "8:20", "08.20", "8h20".
 * Arabic-Indic digits, sent by some Arabic keyboards, are read as normal digits.
 *
 * Returns the time as "HH:MM", or null when it is not a real time of day.
 * Three bare digits ("082") are refused on purpose: while someone types "0820",
 * no unfinished value may be read as another time.
 */
const TIME = /^(?:(\d{2})(\d{2})|(\d{1,2})[:.hH：](\d{2}))$/;

function westernDigits(text: string): string {
  return text.replace(/[٠-٩۰-۹]/g, (digit) => {
    const code = digit.charCodeAt(0);
    return String(code - (code >= 0x06f0 ? 0x06f0 : 0x0660));
  });
}

export function parseTime(raw: string): string | null {
  const match = TIME.exec(westernDigits(raw.trim()));
  if (!match) return null;
  const hours = Number(match[1] ?? match[3]);
  const minutes = Number(match[2] ?? match[4]);
  if (hours > 23 || minutes > 59) return null;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}
