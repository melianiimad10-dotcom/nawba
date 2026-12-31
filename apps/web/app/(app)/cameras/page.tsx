import type { CameraDto } from '@nawba/shared';
import { redirect } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { getLocale } from '@/lib/i18n/server';
import { canManageCameras, canWatchCameras } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { CameraWall } from './camera-wall';
import { cameraCopy } from './copy';

/** Live video wall. Those who may not watch are sent to the viewing register. */
export default async function CamerasPage() {
  const [user, token, locale] = await Promise.all([
    requireUser(),
    getSessionToken(),
    getLocale(),
  ]);
  if (!canWatchCameras(user)) redirect('/cameras/register');
  const cameras = await apiFetch<CameraDto[]>('/api/cameras', {}, token).catch(
    () => null,
  );
  if (!cameras) {
    return (
      <p className="alert alert-danger" role="alert">
        {cameraCopy[locale].wall.loadError}
      </p>
    );
  }
  return (
    <CameraWall
      initial={cameras}
      timeZone={user.timezone}
      canManage={canManageCameras(user)}
    />
  );
}
