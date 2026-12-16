'use client';

import { Check, Copy, KeyRound } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormFeedback } from '@/components/ui/form-feedback';
import type { Messages } from '@/lib/i18n/types';
import { MANAGEABLE_ROLES } from '@/lib/user-roles';

/** Account status badge and activate/deactivate action. */
function UserStatusSection({
  status,
  pending,
  onCall,
  t,
}: {
  status: string;
  pending: string | null;
  onCall: (action: string, body?: Record<string, unknown>) => void;
  t: Messages['users'];
}) {
  const toggleAction = status === 'active' ? 'deactivate' : 'activate';
  return (
    <section className="user-drawer-section">
      <div className="user-drawer-status">
        <h3>{t.status}</h3>
        <Badge tone={status === 'active' ? 'success' : 'danger'} dot>
          {status === 'active' ? t.active : t.inactive}
        </Badge>
      </div>
      <div className="form-actions">
        <Button
          type="button"
          variant={status === 'active' ? 'danger' : 'primary'}
          size="sm"
          loading={pending === toggleAction}
          disabled={pending !== null}
          onClick={() => onCall(toggleAction)}
        >
          {status === 'active' ? t.deactivate : t.activate}
        </Button>
      </div>
    </section>
  );
}

/** Role checkbox grid with a save action. */
function UserRolesSection({
  roles,
  pending,
  onToggleRole,
  onSaveRoles,
  messages,
}: {
  roles: string[];
  pending: string | null;
  onToggleRole: (role: string) => void;
  onSaveRoles: () => void;
  messages: Messages;
}) {
  const t = messages.users;
  return (
    <section className="user-drawer-section">
      <h3>{t.roles}</h3>
      <div className="role-grid">
        {MANAGEABLE_ROLES.map((role) => (
          <label key={role}>
            <input
              type="checkbox"
              checked={roles.includes(role)}
              onChange={() => onToggleRole(role)}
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
          onClick={onSaveRoles}
        >
          {t.saveRoles}
        </Button>
      </div>
    </section>
  );
}

function UserPasswordResetSection({
  pending,
  resetToken,
  copied,
  onReset,
  onCopy,
  t,
}: {
  pending: string | null;
  resetToken: string | null;
  copied: boolean;
  onReset: () => void;
  onCopy: () => void;
  t: Messages['users'];
}) {
  return (
    <section className="user-drawer-section">
      <h3>{t.resetPassword}</h3>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        loading={pending === 'password-reset'}
        disabled={pending !== null}
        leadingIcon={<KeyRound size={16} aria-hidden="true" />}
        onClick={onReset}
      >
        {pending === 'password-reset' ? t.resetting : t.resetPassword}
      </Button>
      {resetToken ? (
        <div className="user-token-box">
          <p className="user-token-label">{t.resetTokenLabel}</p>
          <code className="user-token-value">{resetToken}</code>
          <p className="muted user-token-hint">{t.resetTokenHint}</p>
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
              onClick={onCopy}
            >
              {copied ? t.copied : t.copy}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

/** Status toggle, password reset token generator, and role editor inside user drawer. */
export function UserDrawerSections({
  status,
  roles,
  pending,
  resetToken,
  copied,
  notice,
  error,
  onCall,
  onToggleRole,
  onCopyToken,
  messages,
}: {
  status: string;
  roles: string[];
  pending: string | null;
  resetToken: string | null;
  copied: boolean;
  notice: string | null;
  error: string | null;
  onCall: (action: string, body?: Record<string, unknown>) => void;
  onToggleRole: (role: string) => void;
  onCopyToken: () => void;
  messages: Messages;
}) {
  const t = messages.users;
  return (
    <div className="user-drawer">
      <UserStatusSection
        status={status}
        pending={pending}
        onCall={onCall}
        t={t}
      />
      <UserPasswordResetSection
        pending={pending}
        resetToken={resetToken}
        copied={copied}
        onReset={() => onCall('password-reset')}
        onCopy={onCopyToken}
        t={t}
      />
      <UserRolesSection
        roles={roles}
        pending={pending}
        onToggleRole={onToggleRole}
        onSaveRoles={() => onCall('roles', { roleNames: roles })}
        messages={messages}
      />
      <FormFeedback error={error} success={notice} />
    </div>
  );
}
