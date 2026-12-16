'use client';

import { BranchOptions } from '@/components/ui/branch-options';
import type { BranchListItem, EmployeeListItem } from '@nawba/shared';
import type { Messages } from '@/lib/i18n/types';
import { MANAGEABLE_ROLES } from '@/lib/user-roles';

export type CreateUserDraft = {
  email: string;
  fullName: string;
  password: string;
  branchId: string;
  employeeId: string;
  roleNames: string[];
};

type CreateUserFieldsProps = {
  form: CreateUserDraft;
  branches: BranchListItem[];
  employees: EmployeeListItem[];
  pending: boolean;
  onUpdate: (field: keyof CreateUserDraft, value: string) => void;
  onSelectEmployee: (employeeId: string) => void;
  onToggleRole: (role: string) => void;
  messages: Messages;
};

/** Name, email, and temporary password inputs. */
function CreateUserIdentityFields({
  form,
  pending,
  onUpdate,
  messages,
}: CreateUserFieldsProps) {
  const t = messages.users;
  return (
    <>
      <label className="field">
        <span>{t.fullName}</span>
        <input
          value={form.fullName}
          onChange={(e) => onUpdate('fullName', e.target.value)}
          required
          minLength={2}
          disabled={pending}
        />
      </label>
      <label className="field">
        <span>{t.email}</span>
        <input
          dir="ltr"
          type="email"
          value={form.email}
          onChange={(e) => onUpdate('email', e.target.value)}
          required
          disabled={pending}
        />
      </label>
      <label className="field">
        <span>{t.password}</span>
        <input
          dir="ltr"
          type="password"
          value={form.password}
          onChange={(e) => onUpdate('password', e.target.value)}
          minLength={12}
          placeholder={t.passwordHint}
          disabled={pending}
        />
      </label>
    </>
  );
}

/** Branch and linked-employee selectors. */
function CreateUserLinkFields({
  form,
  branches,
  employees,
  pending,
  onUpdate,
  onSelectEmployee,
  messages,
}: CreateUserFieldsProps) {
  const t = messages.users;
  return (
    <>
      <label className="field">
        <span>{t.branch}</span>
        <select
          value={form.branchId}
          onChange={(e) => onUpdate('branchId', e.target.value)}
          disabled={pending}
        >
          <option value="">{messages.common.notAvailable}</option>
          <BranchOptions branches={branches} />
        </select>
      </label>
      <label className="field">
        <span>{t.employee}</span>
        <select
          value={form.employeeId}
          onChange={(e) => onSelectEmployee(e.target.value)}
          disabled={pending}
        >
          <option value="">{t.unlinked}</option>
          {employees.map((employee) => (
            <option key={employee.id} value={employee.id}>
              {employee.fullName} ({employee.employeeNumber})
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

/** Role checkbox grid. */
function CreateUserRoleFields({
  form,
  pending,
  onToggleRole,
  messages,
}: CreateUserFieldsProps) {
  return (
    <div className="field">
      <span>{messages.users.roles}</span>
      <div className="role-grid">
        {MANAGEABLE_ROLES.map((role) => (
          <label key={role}>
            <input
              type="checkbox"
              checked={form.roleNames.includes(role)}
              onChange={() => onToggleRole(role)}
              disabled={pending}
            />
            {messages.roles[role]}
          </label>
        ))}
      </div>
    </div>
  );
}

/** Renders the form fields for creating a new Nawba user account. */
export function CreateUserFields(props: CreateUserFieldsProps) {
  return (
    <>
      <CreateUserIdentityFields {...props} />
      <CreateUserLinkFields {...props} />
      <CreateUserRoleFields {...props} />
    </>
  );
}
