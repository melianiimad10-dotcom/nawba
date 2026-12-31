import { redirect } from 'next/navigation';
import type { CameraDto } from '@nawba/shared';
import { apiFetch } from '@/lib/api';
import { loadControl } from '@/lib/control';
import { getLocale } from '@/lib/i18n/server';
import { canManageAttendance, canWatchCameras } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { ControlRoom } from './control-room';

/** Full-screen live view of the company, for a wall display or a manager. */
export default async function ControlPage() {
  const user = await requireUser();
  if (!canManageAttendance(user)) redirect('/dashboard');
  const [token, locale] = await Promise.all([getSessionToken(), getLocale()]);
  const [initial, cameras] = await Promise.all([
    loadControl(token),
    // Null hides the band: no right to watch, or the list could not be read.
    canWatchCameras(user)
      ? apiFetch<CameraDto[]>('/api/cameras', {}, token).catch(() => null)
      : null,
  ]);
  return (
    <ControlRoom
      initial={initial}
      cameras={cameras}
      locale={locale}
      timeZone={user.timezone}
    />
  );
}
