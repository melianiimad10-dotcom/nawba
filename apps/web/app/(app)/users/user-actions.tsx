'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { UserListItem } from '@nawba/shared';
import { ActionDrawer } from '@/components/ui/action-drawer';
import { useI18n } from '@/lib/i18n/client';
import type { Messages } from '@/lib/i18n/types';
import { UserDrawerSections } from './user-drawer-sections';

function userActionError(status: number, messages: Messages): string {
  if (status === 401) return messages.errors.unauthorized;
  if (status === 403) return messages.errors.forbidden;
  if (status === 400) return messages.errors.validation;
  return messages.users.errorAction;
}

/** Status, role, and password-reset state for one user account. */
function useUserActions(user: UserListItem, messages: Messages) {
  const router = useRouter();
  const t = messages.users;
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [roles, setRoles] = useState<string[]>(user.roles);
  const [status, setStatus] = useState(user.status);
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function call(action: string, body: Record<string, unknown> = {}) {
    setPending(action);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/users/${user.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...body }),
      });
      if (!response.ok) {
        setError(userActionError(response.status, messages));
        return;
      }
      const result = (await response.json().catch(() => ({}))) as {
        token?: unknown;
      };
      if (action === 'password-reset' && result.token) {
        // After the #, so the token never reaches a server log.
        setResetToken(
          `${window.location.origin}/reset-password#${String(result.token)}`,
        );
        setCopied(false);
      } else if (action === 'roles') {
        setNotice(t.rolesSaved);
      } else if (action === 'activate' || action === 'deactivate') {
        setStatus(action === 'activate' ? 'active' : 'inactive');
        setNotice(t.statusUpdated);
      }
      router.refresh();
    } catch {
      setError(t.connection);
    } finally {
      setPending(null);
    }
  }

  function toggleRole(role: string) {
    setRoles((current) =>
      current.includes(role)
        ? current.filter((item) => item !== role)
        : [...current, role],
    );
  }

  async function copyToken() {
    if (!resetToken) return;
    try {
      await navigator.clipboard.writeText(resetToken);
      setCopied(true);
      setError(null);
    } catch {
      setCopied(false);
      setError(t.copyError);
    }
  }

  return {
    pending,
    error,
    notice,
    roles,
    status,
    resetToken,
    copied,
    call,
    toggleRole,
    copyToken,
  };
}

/** Drawer trigger and state controller for user status, role, and password reset actions. */
export function UserActions({ user }: { user: UserListItem }) {
  const { messages } = useI18n();
  const t = messages.users;
  const state = useUserActions(user, messages);

  return (
    <ActionDrawer
      trigger={t.manage}
      title={user.fullName}
      description={user.email}
      closeLabel={messages.common.close}
    >
      <UserDrawerSections
        status={state.status}
        roles={state.roles}
        pending={state.pending}
        resetToken={state.resetToken}
        copied={state.copied}
        notice={state.notice}
        error={state.error}
        onCall={(action, body) => void state.call(action, body)}
        onToggleRole={state.toggleRole}
        onCopyToken={() => void state.copyToken()}
        messages={messages}
      />
    </ActionDrawer>
  );
}
