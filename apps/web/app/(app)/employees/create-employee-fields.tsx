'use client';

import { BranchOptions } from '@/components/ui/branch-options';
import type { BranchListItem } from '@nawba/shared';
import type { Messages } from '@/lib/i18n/types';

const employmentTypes = [
  'full_time',
  'part_time',
  'contract',
  'intern',
] as const;

export type CreateEmployeeDraft = {
  fullName: string;
  employeeNumber: string;
  branchId: string;
  email: string;
  phone: string;
  jobTitle: string;
  employmentType: string;
  startDate: string;
};

type CreateEmployeeFieldsProps = {
  form: CreateEmployeeDraft;
  branches: BranchListItem[];
  pending: boolean;
  onUpdate: (field: keyof CreateEmployeeDraft, value: string) => void;
  t: Messages['employees'];
};

/** Name, employee number, and branch inputs. */
function CreateEmployeeIdentityFields({
  form,
  branches,
  pending,
  onUpdate,
  t,
}: CreateEmployeeFieldsProps) {
  return (
    <>
      <label className="field">
        <span>{t.fields.fullName}</span>
        <input
          value={form.fullName}
          onChange={(e) => onUpdate('fullName', e.target.value)}
          required
          minLength={2}
          disabled={pending}
        />
      </label>
      <label className="field">
        <span>{t.fields.employeeNumber}</span>
        <input
          dir="ltr"
          value={form.employeeNumber}
          onChange={(e) => onUpdate('employeeNumber', e.target.value)}
          required
          disabled={pending}
          placeholder={t.employeeNumberPlaceholder}
        />
      </label>
      <label className="field">
        <span>{t.fields.branch}</span>
        <select
          value={form.branchId}
          onChange={(e) => onUpdate('branchId', e.target.value)}
          required
          disabled={pending}
        >
          <BranchOptions branches={branches} />
        </select>
      </label>
    </>
  );
}

/** Job title, contact, employment type, and start date inputs. */
function CreateEmployeeProfileFields({
  form,
  pending,
  onUpdate,
  t,
}: CreateEmployeeFieldsProps) {
  return (
    <>
      <label className="field">
        <span>{t.fields.jobTitle}</span>
        <input
          value={form.jobTitle}
          onChange={(e) => onUpdate('jobTitle', e.target.value)}
          disabled={pending}
        />
      </label>
      <label className="field">
        <span>{t.fields.email}</span>
        <input
          dir="ltr"
          type="email"
          value={form.email}
          onChange={(e) => onUpdate('email', e.target.value)}
          disabled={pending}
        />
      </label>
      <label className="field">
        <span>{t.fields.phone}</span>
        <input
          dir="ltr"
          value={form.phone}
          onChange={(e) => onUpdate('phone', e.target.value)}
          disabled={pending}
        />
      </label>
      <label className="field">
        <span>{t.fields.employmentType}</span>
        <select
          value={form.employmentType}
          onChange={(e) => onUpdate('employmentType', e.target.value)}
          disabled={pending}
        >
          {employmentTypes.map((value) => (
            <option key={value} value={value}>
              {t.types[value]}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>{t.fields.startDate}</span>
        <input
          type="date"
          value={form.startDate}
          onChange={(e) => onUpdate('startDate', e.target.value)}
          required
          disabled={pending}
        />
      </label>
    </>
  );
}

/** Input grid for registering a new employee in a branch. */
export function CreateEmployeeFields(props: CreateEmployeeFieldsProps) {
  return (
    <>
      <CreateEmployeeIdentityFields {...props} />
      <CreateEmployeeProfileFields {...props} />
    </>
  );
}
