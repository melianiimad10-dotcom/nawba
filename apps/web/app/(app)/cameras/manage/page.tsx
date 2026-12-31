import type { BranchListItem, CameraDto } from '@nawba/shared';
import { redirect } from 'next/navigation';
import { ButtonLink } from '@/components/ui/button-link';
import { PageHeader } from '@/components/ui/page-header';
import { apiFetch } from '@/lib/api';
import { getLocale } from '@/lib/i18n/server';
import { canManageCameras } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { cameraCopy } from '../copy';
import { CameraDrawer } from './camera-drawer';
import { CameraTable } from './camera-table';
import '../records.css';

/** Cameras of the company: add, change, film, archive. Administrators only. */
export default async function ManageCamerasPage() {
  const [user, token, locale] = await Promise.all([
    requireUser(),
    getSessionToken(),
    getLocale(),
  ]);
  if (!canManageCameras(user)) redirect('/cameras/register');
  const [cameras, branches] = await Promise.all([
    apiFetch<CameraDto[]>('/api/cameras', {}, token).catch(() => null),
    apiFetch<BranchListItem[]>('/api/branches', {}, token).catch(() => null),
  ]);
  const t = cameraCopy[locale];
  return (
    <div className="stack">
      <PageHeader
        title={t.manage.title}
        description={t.manage.description}
        actions={
          <>
            <ButtonLink href="/cameras">{t.wall.wall}</ButtonLink>
            {branches?.length ? <CameraDrawer branches={branches} /> : null}
          </>
        }
      />
      {cameras && branches ? (
        <CameraTable cameras={cameras} />
      ) : (
        <p className="alert alert-danger" role="alert">
          {t.wall.loadError}
        </p>
      )}
    </div>
  );
}
