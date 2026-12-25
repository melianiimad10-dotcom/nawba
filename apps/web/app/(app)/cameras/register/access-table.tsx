import type { CameraAccessDto, CameraAccessPage } from '@nawba/shared';
import { Badge } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button-link';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { Table, TableWrap } from '@/components/ui/table';
import { interpolate } from '@/lib/i18n/interpolate';
import type { Messages } from '@/lib/i18n/types';
import type { CameraCopy } from '../copy';
import { durationOf, stampOf } from '../time';

interface RowDisplay {
  timeZone: string;
  roles: Messages['roles'];
  /** Managers read names. Employees receive none and get no empty column. */
  named: boolean;
  t: CameraCopy;
}

function roleName(role: string, roles: Messages['roles']): string {
  return role in roles ? roles[role as keyof typeof roles] : role;
}

/** One page of the register, in the order the API sends it. */
export function AccessTable({
  accesses,
  ...display
}: RowDisplay & { accesses: CameraAccessPage }) {
  const { named, t } = display;
  const r = t.register;
  const viewer = named ? [r.viewer] : [];
  const columns = [
    r.started,
    r.duration,
    r.camera,
    t.manage.branch,
    ...viewer,
    r.role,
    r.purpose,
  ];
  return (
    <Panel>
      <PanelHeader title={interpolate(r.total, { total: accesses.total })} />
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
            {accesses.items.map((access) => (
              <AccessRow key={access.id} access={access} {...display} />
            ))}
          </tbody>
        </Table>
      </TableWrap>
      <Pages accesses={accesses} t={t} />
    </Panel>
  );
}

function AccessRow({
  access,
  timeZone,
  roles,
  named,
  t,
}: RowDisplay & { access: CameraAccessDto }) {
  return (
    <tr>
      <td className="cam-when">
        <bdi dir="ltr">{stampOf(Date.parse(access.startedAt), timeZone)}</bdi>
      </td>
      <td className="cam-when">
        {access.durationSeconds === null ? (
          <Badge tone="info" dot>
            {t.register.inProgress}
          </Badge>
        ) : (
          <bdi dir="ltr">{durationOf(access.durationSeconds)}</bdi>
        )}
      </td>
      <td>
        {access.cameraName} <span className="muted">· {t.zones[access.zone]}</span>
      </td>
      <td>{access.branchName}</td>
      {named ? <td>{access.viewerName ?? '—'}</td> : null}
      <td>{roleName(access.viewerRole, roles)}</td>
      <td>{t.purposes[access.purpose]}</td>
    </tr>
  );
}

function Pages({ accesses, t }: { accesses: CameraAccessPage; t: CameraCopy }) {
  const { page, total, pageSize } = accesses;
  const pages = Math.ceil(total / pageSize);
  if (pages < 2) return null;
  return (
    <nav className="cam-pages" aria-label={t.register.title}>
      {page > 1 ? (
        <ButtonLink size="sm" href={`/cameras/register?page=${page - 1}`}>
          {t.register.previous}
        </ButtonLink>
      ) : null}
      <span className="muted">{interpolate(t.register.page, { page, pages })}</span>
      {page < pages ? (
        <ButtonLink size="sm" href={`/cameras/register?page=${page + 1}`}>
          {t.register.next}
        </ButtonLink>
      ) : null}
    </nav>
  );
}
