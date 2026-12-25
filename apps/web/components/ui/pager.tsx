import type { PagedResult } from '@nawba/shared';
import { interpolate } from '@/lib/i18n/interpolate';
import type { Messages } from '@/lib/i18n/types';
import { ButtonLink } from './button-link';

/** A page number typed in the address may be anything. */
export function pageOf(value: string | undefined): number {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

/** Links to the pages before and after, with the filters kept. */
export function Pager({
  path,
  page,
  list,
  query = {},
  messages,
}: {
  path: string;
  page: number;
  list: Pick<PagedResult<unknown>, 'total' | 'pageSize'>;
  query?: Record<string, string>;
  messages: Messages;
}) {
  const pages = Math.max(1, Math.ceil(list.total / list.pageSize));
  if (pages === 1 && page === 1) return null;
  const t = messages.nav;
  const to = (target: number) =>
    `${path}?${new URLSearchParams({ ...query, page: String(target) })}`;
  return (
    <nav className="form-actions" aria-label={interpolate(t.pageOf, { page, pages })}>
      {page > 1 ? <ButtonLink href={to(Math.min(page - 1, pages))}>{t.previousPage}</ButtonLink> : null}
      <span>{interpolate(t.pageOf, { page, pages })}</span>
      {page < pages ? <ButtonLink href={to(page + 1)}>{t.nextPage}</ButtonLink> : null}
    </nav>
  );
}
