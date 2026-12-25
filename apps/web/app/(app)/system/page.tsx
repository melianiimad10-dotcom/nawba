import type { SystemStatusDto } from '@nawba/shared';
import { notFound } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { getI18n } from '@/lib/i18n/server';
import { canViewSystem } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { systemCopy } from './copy';
import { ServerRoom } from './server-room';
import '../../ops.css';
import './system.css';

export default async function SystemPage() {
  const [user, token, { locale }] = await Promise.all([
    requireUser(),
    getSessionToken(),
    getI18n(),
  ]);
  if (!canViewSystem(user)) notFound();
  const initial = await apiFetch<SystemStatusDto>('/api/system/status', {}, token).catch(
    () => null,
  );
  return (
    <ServerRoom
      initial={initial}
      locale={locale === 'ar' ? 'ar-DZ' : locale}
      timeZone={user.timezone}
      t={systemCopy[locale]}
    />
  );
}
