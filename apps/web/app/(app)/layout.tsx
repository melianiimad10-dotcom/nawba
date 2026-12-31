import { I18nProvider } from '@/lib/i18n/client';
import type { ReactNode } from 'react';
import { getI18n } from '@/lib/i18n/server';
import { apiFetch } from '@/lib/api';
import { canManageBranches } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { AppShell } from './app-shell';
import { loadSetup } from './start/load';
import { nextStep, startSteps } from './start/steps';
import { WitnessGuard } from './witness/witness-guard';

export default async function AppLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await requireUser();
  const { messages, locale } = await getI18n();
  const token = await getSessionToken();
  const [setup, unread] = await Promise.all([
    canManageBranches(user) ? loadSetup(token) : null,
    apiFetch<{ count: number }>('/api/notifications/unread-count', {}, token).then(
      ({ count }) => count,
      () => null,
    ),
  ]);
  const settingUp = nextStep(startSteps(setup)) !== null;
  const primaryRole = user.roles[0] ?? 'employee';
  const roleName =
    primaryRole in messages.roles
      ? messages.roles[primaryRole as keyof typeof messages.roles]
      : messages.roles.employee;

  return (
    <I18nProvider locale={locale} messages={messages}>
      <AppShell user={user} roleName={roleName} settingUp={settingUp} unread={unread}>
        <WitnessGuard userId={user.id} organizationId={user.organizationId} />
        {children}
      </AppShell>
    </I18nProvider>
  );
}
