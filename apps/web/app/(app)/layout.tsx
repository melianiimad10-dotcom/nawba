import { I18nProvider } from '@/lib/i18n/client';
import type { ReactNode } from 'react';
import { getI18n } from '@/lib/i18n/server';
import { requireUser } from '@/lib/session';
import { AppShell } from './app-shell';
import { WitnessGuard } from './witness/witness-guard';

export default async function AppLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await requireUser();
  const { messages, locale } = await getI18n();
  const primaryRole = user.roles[0] ?? 'employee';
  const roleName =
    primaryRole in messages.roles
      ? messages.roles[primaryRole as keyof typeof messages.roles]
      : messages.roles.employee;

  return (
    <I18nProvider locale={locale} messages={messages}>
      <AppShell user={user} roleName={roleName}>
        <WitnessGuard userId={user.id} organizationId={user.organizationId} />
        {children}
      </AppShell>
    </I18nProvider>
  );
}
