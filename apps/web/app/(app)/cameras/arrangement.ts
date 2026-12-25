export type Layout = 'auto' | 1 | 4 | 9;

export const LAYOUTS: readonly Layout[] = ['auto', 1, 4, 9];
export const MAX_TILES = 9;

export interface Arrangement {
  columns: number;
  rows: number;
  page: number;
  pages: number;
  /** Range of the cameras shown on this page. */
  start: number;
  end: number;
}

/** Smallest grid that holds `count` pictures without tiny tiles. */
function autoColumns(count: number): number {
  if (count <= 1) return 1;
  return count <= 4 ? 2 : 3;
}

/** Place cameras on a page. The page is kept inside the existing ones. */
export function arrange(count: number, layout: Layout, wantedPage: number): Arrangement {
  const perPage = layout === 'auto' ? MAX_TILES : layout;
  const pages = Math.max(1, Math.ceil(count / perPage));
  const page = Math.min(Math.max(1, wantedPage), pages);
  const start = (page - 1) * perPage;
  const end = Math.min(count, start + perPage);
  const columns = layout === 'auto' ? autoColumns(end - start) : Math.sqrt(layout);
  const rows =
    layout === 'auto' ? Math.max(1, Math.ceil((end - start) / columns)) : columns;
  return { columns, rows, page, pages, start, end };
}

export type WallCommand =
  { type: 'enlarge'; index: number } | { type: 'fullScreen' } | { type: 'back' };

type KeyPress = Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'altKey' | 'metaKey'>;

/**
 * Physical keys, not characters: digits need Shift on a French keyboard and
 * the F key types another letter on an Arabic one.
 */
export function wallCommand(press: KeyPress): WallCommand | null {
  if (press.ctrlKey || press.altKey || press.metaKey) return null;
  const digit = /^(?:Digit|Numpad)([1-9])$/.exec(press.code)?.[1];
  if (digit) return { type: 'enlarge', index: Number(digit) - 1 };
  if (press.code === 'KeyF') return { type: 'fullScreen' };
  if (press.code === 'Escape') return { type: 'back' };
  return null;
}
