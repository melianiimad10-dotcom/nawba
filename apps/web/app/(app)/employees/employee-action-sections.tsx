'use client';

import { BranchOptions } from '@/components/ui/branch-options';
import type { FormEvent } from 'react';
import type { BranchListItem } from '@nawba/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { Messages } from '@/lib/i18n/messages';

const employmentTypes = ['full_time', 'part_time', 'contract', 'intern'] as const;

export type EmployeeProfileDraft = {
  fullName: string;
  email: string;
  phone: string;
  jobTitle: string;
  employmentType: string;
};

interface ProfileFieldsProps {
  profile: EmployeeProfileDraft;
  setProfile: (updater: (prev: EmployeeProfileDraft) => EmployeeProfileDraft) => void;
  t: Messages['employees'];
}

function statusTone(status: string): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 'active') return 'success';
  if (status === 'suspended') return 'warning';
  if (status === 'terminated') return 'danger';
  return 'neutral';
}

/** Name and job title inputs for the employee profile section. */
function EmployeeIdentityFields({ profile, setProfile, t }: ProfileFieldsProps) {
  return (
    <>
      <label className="field">
        <span>{t.fields.fullName}</span>
        <input
          value={profile.fullName}
          onChange={(e) => setProfile((c) => ({ ...c, fullName: e.target.value }))}
          required
        />
      </label>
      <label className="field">
        <span>{t.fields.jobTitle}</span>
        <input
          value={profile.jobTitle}
          onChange={(e) => setProfile((c) => ({ ...c, jobTitle: e.target.value }))}
        />
      </label>
    </>
  );
}

/** Contact and employment type inputs for the employee profile section. */
function EmployeeContactFields({ profile, setProfile, t }: ProfileFieldsProps) {
  return (
    <>
      <label className="field">
        <span>{t.fields.email}</span>
        <input
          dir="ltr"
          type="email"
          value={profile.email}
          onChange={(e) => setProfile((c) => ({ ...c, email: e.target.value }))}
        />
      </label>
      <label className="field">
        <span>{t.fields.phone}</span>
        <input
          dir="ltr"
          value={profile.phone}
          onChange={(e) => setProfile((c) => ({ ...c, phone: e.target.value }))}
        />
      </label>
      <label className="field">
        <span>{t.fields.employmentType}</span>
        <select
          value={profile.employmentType}
          onChange={(e) => setProfile((c) => ({ ...c, employmentType: e.target.value }))}
        >
          {employmentTypes.map((value) => (
            <option key={value} value={value}>
              {t.types[value]}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

/** Form section for updating an employee's core profile fields. */
export function EmployeeProfileSection({
  profile,
  setProfile,
  pending,
  onSubmit,
  t,
}: ProfileFieldsProps & {
  pending: string | null;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <section className="employee-drawer-section">
      <h3>{t.editTitle}</h3>
      <p className="muted">{t.editHint}</p>
      <form className="form" onSubmit={onSubmit}>
        <EmployeeIdentityFields profile={profile} setProfile={setProfile} t={t} />
        <EmployeeContactFields profile={profile} setProfile={setProfile} t={t} />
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
    </section>
  );
}

/** Form section for transferring an employee across branches or departments. */
export function EmployeeTransferSection({
  branchId,
  departmentId,
  branches,
  departments,
  pending,
  onBranchChange,
  onDepartmentChange,
  onSubmit,
  messages,
}: {
  branchId: string;
  departmentId: string;
  branches: BranchListItem[];
  departments: Array<{ id: string; name: string }>;
  pending: string | null;
  onBranchChange: (nextBranchId: string) => void;
  onDepartmentChange: (nextDeptId: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  messages: Messages;
}) {
  const t = messages.employees;
  return (
    <section className="employee-drawer-section">
      <h3>{t.transferTitle}</h3>
      <p className="muted">{t.transferHint}</p>
      <form className="form" onSubmit={onSubmit}>
        <label className="field">
          <span>{t.fields.branch}</span>
          <select value={branchId} onChange={(e) => onBranchChange(e.target.value)}>
            <BranchOptions branches={branches} />
          </select>
        </label>
        <label className="field">
          <span>{t.fields.department}</span>
          <select value={departmentId} onChange={(e) => onDepartmentChange(e.target.value)}>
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
    </section>
  );
}

/** Controls for activating, suspending, or terminating an employee record. */
export function EmployeeStatusSection({
  status,
  reason,
  pending,
  onReasonChange,
  onChangeStatus,
  t,
}: {
  status: string;
  reason: string;
  pending: string | null;
  onReasonChange: (next: string) => void;
  onChangeStatus: (next: string) => void;
  t: Messages['employees'];
}) {
  const statusLabel =
    status === 'active'
      ? t.active
      : status === 'suspended'
        ? t.statusSuspended
        : status === 'terminated'
          ? t.statusTerminated
          : status;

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
          onChange={(e) => onReasonChange(e.target.value)}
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
          onClick={() => onChangeStatus('active')}
        >
          {t.activate}
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          loading={pending === 'status-suspended'}
          disabled={pending !== null || status === 'suspended'}
          onClick={() => onChangeStatus('suspended')}
        >
          {t.suspend}
        </Button>
        <Button
          type="button"
          variant="danger"
          size="sm"
          loading={pending === 'status-terminated'}
          disabled={pending !== null || status === 'terminated'}
          onClick={() => onChangeStatus('terminated')}
        >
          {t.terminate}
        </Button>
      </div>
    </section>
  );
}
