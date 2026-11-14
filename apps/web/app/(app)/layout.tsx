import type { ReactNode } from 'react';
import { getI18n } from '@/lib/i18n/server';
import { requireUser } from '@/lib/session';
import { AppShell } from './app-shell';

export default async function AppLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await requireUser();
  const { messages } = await getI18n();
  const primaryRole = user.roles[0] ?? 'employee';
  const roleName =
    primaryRole in messages.roles
      ? messages.roles[primaryRole as keyof typeof messages.roles]
      : messages.roles.employee;

  return (
    <AppShell user={user} roleName={roleName}>
      {children}
    </AppShell>
  );
}
