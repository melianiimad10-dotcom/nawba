import { redirect } from 'next/navigation';
import { canManageHR, type HRData } from '@nawba/shared';
import { requireUser, getSessionToken } from '@/lib/session';
import { apiFetch } from '@/lib/api';
import { getLocale } from '@/lib/i18n/server';
import { words } from './copy';
import { Workspace } from './workspace';
import './hr.css';

export default async function HRPage({
  searchParams,
}: {
  searchParams: Promise<{ employee?: string }>;
}) {
  const user = await requireUser();
  if (!canManageHR(user)) redirect('/dashboard');
  const t = words(await getLocale());
  const data = await apiFetch<HRData>(
    '/api/hr',
    {},
    await getSessionToken(),
  ).catch(() => null);
  if (!data)
    return (
      <section className="ui-panel">
        <h1>{t.name}</h1>
        <p role="alert">{t.error}</p>
        <a href="/hr">{t.retry}</a>
      </section>
    );
  const { employee } = await searchParams;
  const initial = data.people.find((p) => p.id === employee)?.id ?? '';
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: user.timezone || 'Africa/Algiers',
  }).format(new Date());
  return (
    <Workspace key={initial} data={data} initial={initial} today={today} />
  );
}
