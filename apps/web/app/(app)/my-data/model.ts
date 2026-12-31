import type { MyDataDocument, MyDataLocale, MyDataPayslip } from '@nawba/shared';
import type { MyDataCopy } from './copy';

type Cell = string | number | null;

/**
 * Builds a CSV file. A text that a spreadsheet would run as a formula gets an
 * apostrophe in front, as in the other exports of Nawba.
 */
export function toCsv(rows: Cell[][]): string {
  const cell = (value: Cell) => {
    if (typeof value === 'number') return String(value);
    const text = value ?? '';
    const formula = /^[\s\u0000-\u001f]*[=+\-@]/.test(text);
    return `"${formula ? "'" : ''}${text.replaceAll('"', '""')}"`;
  };
  return `\uFEFF${rows.map((row) => row.map(cell).join(';')).join('\r\n')}`;
}

export function eventsCsv({ parts }: MyDataDocument, t: MyDataCopy['events']): string {
  return toCsv([
    [t.at, t.type, t.source, t.branch, t.by, t.reason, t.entry, t.hash],
    ...parts.attendanceEvents.items.map((event) => [
      event.occurredAt,
      event.type,
      event.source,
      event.branch,
      event.recordedBy,
      event.reason,
      event.proof?.entry ?? null,
      event.proof?.receipt?.hash ?? null,
    ]),
  ]);
}

const dinars = (centimes: number) => (centimes / 100).toFixed(2);

/** One line per version; a draft has one line without amounts. */
function slipRows(slip: MyDataPayslip): Cell[][] {
  const withheld = slip.withheld.join(', ');
  if (slip.versions.length === 0) {
    const blank = [null, null, null, null, null];
    return [[slip.month, slip.version, slip.status, ...blank, slip.reference, withheld]];
  }
  return slip.versions.map(({ version, status, recordedAt, content }) => [
    slip.month,
    version,
    status,
    recordedAt,
    dinars(content.gross),
    dinars(content.cnas),
    dinars(content.irg),
    dinars(content.net),
    status === 'paid' ? slip.reference : null,
    withheld,
  ]);
}

export function payslipsCsv({ parts }: MyDataDocument, t: MyDataCopy['slips']): string {
  return toCsv([
    [
      t.month,
      t.version,
      t.status,
      t.recorded,
      t.gross,
      t.cnas,
      t.irg,
      t.net,
      t.reference,
      t.withheld,
    ],
    ...parts.payslips.items.flatMap(slipRows),
  ]);
}

/** A name that says nothing about the person. */
export function fileName(copy: MyDataDocument, part: string, extension: string): string {
  return `nawba-${part}-${copy.generatedAt.slice(0, 10)}.${extension}`;
}

export type ExportFailure = 'wrong' | 'tooMany' | 'failed';

/** Asks for the copy, or tells why it was refused. */
export async function requestCopy(
  password: string,
  locale: MyDataLocale,
): Promise<{ copy: MyDataDocument } | { failure: ExportFailure }> {
  try {
    const response = await fetch('/api/my-data', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({ password, locale }),
    });
    if (response.ok) return { copy: (await response.json()) as MyDataDocument };
    if (response.status === 400) return { failure: 'wrong' };
    return { failure: response.status === 429 ? 'tooMany' : 'failed' };
  } catch {
    return { failure: 'failed' };
  }
}

/** Saves a file made in the page. Its address is released just after. */
export function saveFile(name: string, content: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: `${type};charset=utf-8` }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
