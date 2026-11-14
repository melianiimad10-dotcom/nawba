'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { UserListItem } from '@workforce/shared';
import { Check, Copy, KeyRound } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { useI18n } from '@/lib/i18n/client';
import { MANAGEABLE_ROLES } from '@/lib/user-roles';

export function UserActions({ user }: { user: UserListItem }) {
  const router = useRouter();
  const { messages } = useI18n();
  const t = messages.users;
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [roles, setRoles] = useState<string[]>(user.roles);
  const [status, setStatus] = useState(user.status);
  const [resetToken, setResetToken] = useState<string | null>(
    null,
  );
  const [copied, setCopied] = useState(false);

  async function call(
    action: string,
    body: Record<string, unknown> = {},
  ) {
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
        setError(
          response.status === 401
            ? messages.errors.unauthorized
            : response.status === 403
              ? messages.errors.forbidden
              : response.status === 400
                ? messages.errors.validation
                : t.errorAction,
        );
        return;
      }

      const result = (await response
        .json()
        .catch(() => ({}))) as { token?: unknown };

      if (action === 'password-reset' && result.token) {
        setResetToken(String(result.token));
        setCopied(false);
      } else if (action === 'roles') {
        setNotice(t.rolesSaved);
      } else if (
        action === 'activate' ||
        action === 'deactivate'
      ) {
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
        ? current.filter((name) => name !== role)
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

  const toggleStatusAction =
    status === 'active' ? 'deactivate' : 'activate';

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => setOpen(true)}
      >
        {t.manage}
      </Button>

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title={user.fullName}
        description={user.email}
        closeLabel={messages.common.close}
      >
        <div className="user-drawer">
          <section className="user-drawer-section">
            <div className="user-drawer-status">
              <h3>{t.status}</h3>
              <Badge
                tone={status === 'active' ? 'success' : 'danger'}
                dot
              >
                {status === 'active' ? t.active : t.inactive}
              </Badge>
            </div>
            <div className="form-actions">
              <Button
                type="button"
                variant={
                  status === 'active' ? 'danger' : 'primary'
                }
                size="sm"
                loading={pending === toggleStatusAction}
                disabled={pending !== null}
                onClick={() => call(toggleStatusAction)}
              >
                {status === 'active'
                  ? t.deactivate
                  : t.activate}
              </Button>
            </div>
          </section>

          <section className="user-drawer-section">
            <h3>{t.resetPassword}</h3>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={pending === 'password-reset'}
              disabled={pending !== null}
              leadingIcon={
                <KeyRound size={16} aria-hidden="true" />
              }
              onClick={() => call('password-reset')}
            >
              {pending === 'password-reset'
                ? t.resetting
                : t.resetPassword}
            </Button>

            {resetToken ? (
              <div className="user-token-box">
                <p className="user-token-label">
                  {t.resetTokenLabel}
                </p>
                <code className="user-token-value">
                  {resetToken}
                </code>
                <p className="muted user-token-hint">
                  {t.resetTokenHint}
                </p>
                <div className="form-actions">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    leadingIcon={
                      copied ? (
                        <Check size={16} aria-hidden="true" />
                      ) : (
                        <Copy size={16} aria-hidden="true" />
                      )
                    }
                    onClick={copyToken}
                  >
                    {copied ? t.copied : t.copy}
                  </Button>
                </div>
              </div>
            ) : null}
          </section>

          <section className="user-drawer-section">
            <h3>{t.roles}</h3>
            <div className="role-grid">
              {MANAGEABLE_ROLES.map((role) => (
                <label key={role}>
                  <input
                    type="checkbox"
                    checked={roles.includes(role)}
                    onChange={() => toggleRole(role)}
                    disabled={pending !== null}
                  />
                  {messages.roles[role]}
                </label>
              ))}
            </div>
            <div className="form-actions">
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={pending === 'roles'}
                disabled={pending !== null || roles.length === 0}
                onClick={() =>
                  call('roles', { roleNames: roles })
                }
              >
                {t.saveRoles}
              </Button>
            </div>
          </section>

          {notice ? (
            <p className="alert alert-success" role="status">
              {notice}
            </p>
          ) : null}
          {error ? (
            <p className="alert alert-danger" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      </Drawer>
    </>
  );
}
