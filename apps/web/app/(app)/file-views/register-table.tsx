import type { FileViewPage } from '@nawba/shared';
import { ButtonLink } from '@/components/ui/button-link';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { Table, TableWrap } from '@/components/ui/table';
import { formatDateTime } from '@/lib/format';
import { interpolate } from '@/lib/i18n/interpolate';
import type { Locale, Messages } from '@/lib/i18n/types';
import type { FileViewsCopy } from './copy';
import { pageLink, type Register } from './model';

interface RegisterTableProps {
  views: FileViewPage;
  register: Register;
  timeZone: string;
  locale: Locale;
  roles: Messages['roles'];
  t: FileViewsCopy;
}

function roleName(role: string, roles: Messages['roles']): string {
  return role in roles ? roles[role as keyof typeof roles] : role;
}

/** One page of the register, newest first. Names appear in an inquiry only. */
export function RegisterTable(props: RegisterTableProps) {
  const { views, register, timeZone, locale, roles, t } = props;
  const named = register.kind === 'inquiry';
  const columns = [t.opened, t.section, t.role, ...(named ? [t.viewer] : [])];
  return (
    <Panel>
      <PanelHeader title={interpolate(t.total, { total: views.total })} />
      <TableWrap>
        <Table>
          <thead>
            <tr>
              {columns.map((label) => (
                <th key={label} scope="col">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {views.items.map((view) => (
              <tr key={view.id}>
                <td>
                  <time dateTime={view.openedAt}>
                    {formatDateTime(view.openedAt, timeZone, locale)}
                  </time>
                </td>
                <td>{t.sections[view.section]}</td>
                <td>{roleName(view.viewerRole, roles)}</td>
                {named ? <td>{view.viewerName ?? '—'}</td> : null}
              </tr>
            ))}
          </tbody>
        </Table>
      </TableWrap>
      <Pages {...props} />
    </Panel>
  );
}

function Pages({ views, register, t }: RegisterTableProps) {
  const { page, total, pageSize } = views;
  const pages = Math.ceil(total / pageSize);
  if (pages < 2) return null;
  return (
    <nav className="views-pages" aria-label={t.title}>
      {page > 1 ? (
        <ButtonLink size="sm" href={pageLink(register, Math.min(page - 1, pages))}>
          {t.previous}
        </ButtonLink>
      ) : null}
      <span className="muted">{interpolate(t.page, { page, pages })}</span>
      {page < pages ? (
        <ButtonLink size="sm" href={pageLink(register, page + 1)}>
          {t.next}
        </ButtonLink>
      ) : null}
    </nav>
  );
}
