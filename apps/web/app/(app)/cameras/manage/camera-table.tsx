'use client';

import type { CameraDto, CameraStatus } from '@nawba/shared';
import { Cctv } from '@/components/icons';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { Table, TableWrap } from '@/components/ui/table';
import { useI18n } from '@/lib/i18n/client';
import { cameraCopy, type CameraCopy } from '../copy';
import { useCameraList } from '../use-camera-list';
import { ArchiveDrawer } from './archive-drawer';
import { CameraDrawer } from './camera-drawer';
import { FilmDrawer } from './film-drawer';

const STATUS_TONES: Record<CameraStatus, BadgeTone> = {
  online: 'success',
  offline: 'danger',
  disabled: 'neutral',
  unavailable: 'warning',
};

function CameraRow({ camera, t }: { camera: CameraDto; t: CameraCopy }) {
  return (
    <tr>
      <td>
        <strong>{camera.name}</strong>
      </td>
      <td>{t.zones[camera.zone]}</td>
      <td>{camera.branchName}</td>
      <td>{t.sources[camera.source]}</td>
      <td>
        <Badge tone={STATUS_TONES[camera.status]} dot>
          {t.statuses[camera.status]}
        </Badge>
      </td>
      <td>{camera.noticePosted ? t.manage.noticeYes : t.manage.noticeNo}</td>
      <td className="cam-count">{camera.viewers}</td>
      <td>
        <div className="cam-actions">
          {camera.source === 'device' && camera.enabled ? (
            <FilmDrawer camera={camera} />
          ) : null}
          <CameraDrawer camera={camera} />
          <ArchiveDrawer camera={camera} />
        </div>
      </td>
    </tr>
  );
}

/** Every camera of the company with its state, refreshed while the page is open. */
export function CameraTable({ cameras: initial }: { cameras: CameraDto[] }) {
  const { locale } = useI18n();
  const t = cameraCopy[locale];
  const { cameras } = useCameraList(initial);
  const m = t.manage;
  const columns = [
    m.name,
    m.zone,
    m.branch,
    m.source,
    m.status,
    m.notice,
    m.viewers,
    m.actions,
  ];
  if (!cameras.length) {
    return (
      <Panel>
        <EmptyState
          icon={<Cctv size={22} aria-hidden="true" />}
          title={m.empty}
          hint={m.emptyHint}
        />
      </Panel>
    );
  }
  return (
    <Panel>
      <PanelHeader title={m.list} />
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
            {cameras.map((camera) => (
              <CameraRow key={camera.id} camera={camera} t={t} />
            ))}
          </tbody>
        </Table>
      </TableWrap>
    </Panel>
  );
}
