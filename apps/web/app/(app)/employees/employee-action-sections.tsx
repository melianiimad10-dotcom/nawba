'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { Messages } from '@/lib/i18n/messages';
import type { BranchListItem } from '@workforce/shared';
import { type FormEvent } from 'react';

export const employmentTypes = [
  'full_time',
  'part_time',
  'contract',
  'intern',
] as const;

export function statusTone(
  status: string,
): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 'active') return 'success';
  if (status === 'suspended') return 'warning';
  if (status === 'terminated') return 'danger';
  return 'neutral';
}

export /** Employee Status Section: presentation separated from page state and data loading. */
function EmployeeStatusSection({
  t,
  status,
  statusLabel,
  reason,
  setReason,
  pending,
  changeStatus,
}: {
  t: Messages['employees'];
  status: string;
  statusLabel: string;
  reason: string;
  setReason: (value: string) => void;
  pending: string | null;
  changeStatus: (next: string) => Promise<void>;
}) {
  return (
    <section className="employee-drawer-section">
      <h3>{t.statusTitle}</h3>
      <p className="muted">{t.statusHint}</p>
      <p>
        <Badge tone={statusTone(status)} dot>
          {statusLabel}
        </Badge>
      </p>
      <label className="field">
        <span>{t.reason}</span>
        <input
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          maxLength={500}
        />
      </label>
      <div className="form-actions">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          loading={pending === 'status-active'}
          disabled={pending !== null || status === 'active'}
          onClick={() => changeStatus('active')}
        >
          {t.activate}
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          loading={pending === 'status-suspended'}
          disabled={pending !== null || status === 'suspended'}
          onClick={() => changeStatus('suspended')}
        >
          {t.suspend}
        </Button>
        <Button
          type="button"
          variant="danger"
          size="sm"
          loading={pending === 'status-terminated'}
          disabled={pending !== null || status === 'terminated'}
          onClick={() => changeStatus('terminated')}
        >
          {t.terminate}
        </Button>
      </div>
    </section>
  );
}

export /** Employee Transfer Fields: presentation separated from page state and data loading. */
function EmployeeTransferFields({
  transfer,
  t,
  branchId,
  setBranchId,
  setDepartmentId,
  branches,
  departmentId,
  messages,
  departments,
  pending,
}: {
  transfer: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  t: Messages['employees'];
  branchId: string;
  setBranchId: (value: string) => void;
  setDepartmentId: (value: string) => void;
  branches: BranchListItem[];
  departmentId: string;
  messages: Messages;
  departments: { id: string; name: string }[];
  pending: string | null;
}) {
  return (
    <form className="form" onSubmit={transfer}>
      <label className="field">
        <span>{t.fields.branch}</span>
        <select
          value={branchId}
          onChange={(event) => {
            setBranchId(event.target.value);
            setDepartmentId('');
          }}
        >
          {branches.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>{t.fields.department}</span>
        <select
          value={departmentId}
          onChange={(event) => setDepartmentId(event.target.value)}
        >
          <option value="">{messages.common.notAvailable}</option>
          {departments.map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
            </option>
          ))}
        </select>
      </label>
      <div className="form-actions">
        <Button
          type="submit"
          variant="primary"
          size="sm"
          loading={pending === 'transfer'}
          disabled={pending !== null}
        >
          {pending === 'transfer' ? t.transferring : t.transfer}
        </Button>
      </div>
    </form>
  );
}

export /** Employee Profile Fields: presentation separated from page state and data loading. */
function EmployeeProfileFields({
  saveProfile,
  t,
  profile,
  setProfile,
  pending,
}: {
  saveProfile: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  t: Messages['employees'];
  profile: {
    fullName: string;
    email: string;
    phone: string;
    jobTitle: string;
    employmentType: string;
  };
  setProfile: import('react').Dispatch<
    import('react').SetStateAction<{
      fullName: string;
      email: string;
      phone: string;
      jobTitle: string;
      employmentType: string;
    }>
  >;
  pending: string | null;
}) {
  return (
    <form className="form" onSubmit={saveProfile}>
      <label className="field">
        <span>{t.fields.fullName}</span>
        <input
          value={profile.fullName}
          onChange={(event) =>
            setProfile((current) => ({
              ...current,
              fullName: event.target.value,
            }))
          }
          required
        />
      </label>
      <label className="field">
        <span>{t.fields.jobTitle}</span>
        <input
          value={profile.jobTitle}
          onChange={(event) =>
            setProfile((current) => ({
              ...current,
              jobTitle: event.target.value,
            }))
          }
        />
      </label>
      <label className="field">
        <span>{t.fields.email}</span>
        <input
          dir="ltr"
          type="email"
          value={profile.email}
          onChange={(event) =>
            setProfile((current) => ({
              ...current,
              email: event.target.value,
            }))
          }
        />
      </label>
      <label className="field">
        <span>{t.fields.phone}</span>
        <input
          dir="ltr"
          value={profile.phone}
          onChange={(event) =>
            setProfile((current) => ({
              ...current,
              phone: event.target.value,
            }))
          }
        />
      </label>
      <label className="field">
        <span>{t.fields.employmentType}</span>
        <select
          value={profile.employmentType}
          onChange={(event) =>
            setProfile((current) => ({
              ...current,
              employmentType: event.target.value,
            }))
          }
        >
          {employmentTypes.map((value) => (
            <option key={value} value={value}>
              {t.types[value]}
            </option>
          ))}
        </select>
      </label>
      <div className="form-actions">
        <Button
          type="submit"
          variant="primary"
          size="sm"
          loading={pending === 'profile'}
          disabled={pending !== null}
        >
          {pending === 'profile' ? t.saving : t.save}
        </Button>
      </div>
    </form>
  );
}
