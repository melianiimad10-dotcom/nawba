import type { CameraDto } from '@nawba/shared';
import { redirect } from 'next/navigation';
import { ButtonLink } from '@/components/ui/button-link';
import { apiFetch } from '@/lib/api';
import { getLocale } from '@/lib/i18n/server';
import { canManageCameras } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { cameraCopy, type CameraCopy } from '../../copy';
import { Publisher } from './publisher';

function obstacle(camera: CameraDto | undefined, t: CameraCopy): string | null {
  if (!camera) return t.publish.missing;
  if (camera.source !== 'device') return t.publish.notDevice;
  return camera.enabled ? null : t.publish.disabled;
}

/** Turn this phone or computer into one of the company's cameras. */
export default async function PublishPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [user, token, locale, { id }] = await Promise.all([
    requireUser(),
    getSessionToken(),
    getLocale(),
    params,
  ]);
  if (!canManageCameras(user)) redirect('/cameras/register');
  const t = cameraCopy[locale];
  const cameras = await apiFetch<CameraDto[]>('/api/cameras', {}, token).catch(
    () => null,
  );
  const camera = cameras?.find((item) => item.id === id);
  const problem = cameras ? obstacle(camera, t) : t.wall.loadError;
  if (problem || !camera) {
    return (
      <div className="stack">
        <p className="alert alert-danger" role="alert">
          {problem}
        </p>
        <div>
          <ButtonLink href="/cameras/manage">{t.manage.title}</ButtonLink>
        </div>
      </div>
    );
  }
  return <Publisher camera={camera} />;
}
