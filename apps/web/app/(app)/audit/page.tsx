import { AUDIT_AREAS, type AuditLogDto, type PagedResult } from '@nawba/shared';
import { redirect } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Field } from '@/components/ui/field';
import { LoadFailed } from '@/components/ui/load-failed';
import { PageHeader } from '@/components/ui/page-header';
import { Pager, pageOf } from '@/components/ui/pager';
import { Panel } from '@/components/ui/panel';
import { Table, TableWrap } from '@/components/ui/table';
import { apiFetch } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { getI18n } from '@/lib/i18n/server';
import type { Messages } from '@/lib/i18n/types';
import { canManageUsers } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { changesOf } from './changes';
import { auditCopy, type AuditCopy } from './copy';

interface Filters {
  area?: string;
  from?: string;
  to?: string;
}

/** Only filters the API accepts: an address typed by hand must not fail. */
function cleanFilters({ area, from, to }: Filters): Record<string, string> {
  const isDate = (value?: string) => /^\d{4}-\d{2}-\d{2}$/.test(value ?? '');
  return {
    ...(area && (AUDIT_AREAS as readonly string[]).includes(area) ? { area } : {}),
    ...(from && isDate(from) ? { from } : {}),
    ...(to && isDate(to) ? { to } : {}),
  };
}

function FilterForm({ filters, t }: { filters: Filters; t: AuditCopy }) {
  return (
    <Panel>
      <form method="get" className="form form-grid report-filters">
        <Field id="audit-area" label={t.area}>
          {(props) => (
            <select {...props} name="area" defaultValue={filters.area ?? ''}>
              <option value="">{t.everything}</option>
              {AUDIT_AREAS.map((area) => (
                <option key={area} value={area}>
                  {t.areas[area]}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field id="audit-from" label={t.from}>
          {(props) => <input {...props} type="date" name="from" defaultValue={filters.from} />}
        </Field>
        <Field id="audit-to" label={t.to}>
          {(props) => <input {...props} type="date" name="to" defaultValue={filters.to} />}
        </Field>
        <div className="form-actions">
          <Button type="submit" variant="primary" size="sm">
            {t.show}
          </Button>
        </div>
      </form>
    </Panel>
  );
}

function Details({ entry, t }: { entry: AuditLogDto; t: AuditCopy }) {
  const changes = changesOf(entry, t);
  return (
    <>
      {entry.reason ? <p>{entry.reason}</p> : null}
      {changes.length > 0 ? (
        <details>
          <summary>
            {t.details} ({changes.length})
          </summary>
          <ul>
            {changes.map(({ field, before, after }) => (
              <li key={field}>
                {field} : {before === null ? null : <del>{before}</del>}{' '}
                {after === null ? null : <ins>{after}</ins>}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </>
  );
}

function Entries({
  items,
  timezone,
  locale,
  roles,
  t,
}: {
  items: AuditLogDto[];
  timezone: string;
  locale: Parameters<typeof formatDateTime>[2];
  roles: Messages['roles'];
  t: AuditCopy;
}) {
  const roleNames = (value: string | null) =>
    (value ?? '')
      .split(',')
      .flatMap((role) => (role in roles ? [roles[role as keyof typeof roles]] : []))
      .join(', ');
  return (
    <TableWrap>
      <Table>
        <caption className="sr-only">{t.title}</caption>
        <thead>
          <tr>
            <th scope="col">{t.when}</th>
            <th scope="col">{t.who}</th>
            <th scope="col">{t.what}</th>
            <th scope="col">{t.about}</th>
            <th scope="col">{t.details}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((entry) => (
            <tr key={entry.id}>
              <td>{formatDateTime(entry.createdAt, timezone, locale)}</td>
              <td>
                <bdi>{entry.actorName ?? t.system}</bdi>
                <div className="muted">{roleNames(entry.actorRole)}</div>
              </td>
              <td>{t.actions[entry.action] ?? entry.action}</td>
              <td>
                <bdi>{entry.subject ?? '—'}</bdi>
              </td>
              <td className="audit-details">
                <Details entry={entry} t={t} />
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </TableWrap>
  );
}

/** Who changed what in the organization. For administrators, and read-only. */
export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<Filters & { page?: string }>;
}) {
  const [user, token, { locale, messages }, params] = await Promise.all([
    requireUser(),
    getSessionToken(),
    getI18n(),
    searchParams,
  ]);
  if (!canManageUsers(user)) redirect('/dashboard');
  const t = auditCopy[locale];
  const filters = cleanFilters(params);
  const page = pageOf(params.page);
  const query = new URLSearchParams({ ...filters, page: String(page), pageSize: '25' });
  const list = await apiFetch<PagedResult<AuditLogDto>>(`/api/audit-logs?${query}`, {}, token).catch(
    () => null,
  );
  return (
    <div className="stack">
      <PageHeader
        title={t.title}
        description={t.intro}
        meta={list ? <Badge tone="neutral">{list.total}</Badge> : undefined}
      />
      <FilterForm filters={filters} t={t} />
      {!list ? (
        <LoadFailed />
      ) : list.items.length === 0 ? (
        <Panel>
          <EmptyState title={t.empty} />
        </Panel>
      ) : (
        <Panel>
          <Entries
            items={list.items}
            timezone={user.timezone}
            locale={locale}
            roles={messages.roles}
            t={t}
          />
        </Panel>
      )}
      {list ? (
        <Pager path="/audit" page={page} list={list} query={filters} messages={messages} />
      ) : null}
    </div>
  );
}
