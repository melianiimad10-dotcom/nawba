import { redirect } from 'next/navigation';
import { ApiError } from '@/lib/api';
import { getLocale } from '@/lib/i18n/server';
import { canManageAttendance } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { loadWall } from '@/lib/wall-source';
import { WallRoom } from './wall-room';

/** Who is here and who is missing, to project in a hall, a kitchen or a workshop. */
export default async function WallPage() {
  const user = await requireUser();
  if (!canManageAttendance(user)) redirect('/dashboard');
  const [token, locale] = await Promise.all([getSessionToken(), getLocale()]);
  const initial = await loadWall(token).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 403) redirect('/dashboard');
    // The screen says that nothing was received and keeps trying.
    return null;
  });
  return (
    <WallRoom
      initial={initial}
      kind={user.organizationKind ?? 'company'}
      locale={locale}
      timeZone={user.timezone}
    />
  );
}
