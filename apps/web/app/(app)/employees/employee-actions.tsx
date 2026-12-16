'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import type { BranchListItem, EmployeeListItem } from '@nawba/shared';
import { ActionDrawer } from '@/components/ui/action-drawer';
import { FormFeedback } from '@/components/ui/form-feedback';
import { resolveApiErrorMessage } from '@/lib/api-error';
import { useI18n } from '@/lib/i18n/client';
import type { Messages } from '@/lib/i18n/messages';
import {
  EmployeeProfileSection,
  EmployeeStatusSection,
  EmployeeTransferSection,
  type EmployeeProfileDraft,
} from './employee-action-sections';

type EmployeeCopy = Messages['employees'];

/** Shared pending/notice/error state and authenticated mutation helper. */
function useEmployeeRequest(messages: Messages) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function call(
    action: string,
    path: string,
    method: 'PATCH' | 'POST',
    body: Record<string, unknown>,
    success: string,
    failure: string,
  ) {
    setPending(action);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        setError(
          resolveApiErrorMessage(response.status, messages.errors, failure),
        );
        return false;
      }
      setNotice(success);
      router.refresh();
      return true;
    } catch {
      setError(failure);
      return false;
    } finally {
      setPending(null);
    }
  }

  return { pending, notice, error, call };
}

/** Profile draft state and submit handler for the employee edit section. */
function useEmployeeProfile(
  employee: EmployeeListItem,
  request: ReturnType<typeof useEmployeeRequest>,
  t: EmployeeCopy,
) {
  const [profile, setProfile] = useState<EmployeeProfileDraft>({
    fullName: employee.fullName,
    email: employee.email ?? '',
    phone: employee.phone ?? '',
    jobTitle: employee.jobTitle ?? '',
    employmentType: employee.employmentType,
  });

  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void request.call(
      'profile',
      `/api/employees/${employee.id}`,
      'PATCH',
      {
        fullName: profile.fullName.trim(),
        email: profile.email.trim() || null,
        phone: profile.phone.trim() || null,
        jobTitle: profile.jobTitle.trim() || null,
        employmentType: profile.employmentType,
      },
      t.updated,
      t.updateError,
    );
  }

  return { profile, setProfile, saveProfile };
}

/** Branch/department selection state with department loading and transfer handler. */
function useEmployeeTransfer(
  employee: EmployeeListItem,
  request: ReturnType<typeof useEmployeeRequest>,
  t: EmployeeCopy,
) {
  const [branchId, setBranchId] = useState(employee.branch.id);
  const [departmentId, setDepartmentId] = useState(
    employee.department?.id ?? '',
  );
  const [departments, setDepartments] = useState<
    Array<{ id: string; name: string }>
  >([]);

  useEffect(() => {
    let active = true;
    if (!branchId) {
      setDepartments([]);
      return () => {
        active = false;
      };
    }
    fetch(`/api/departments?branchId=${encodeURIComponent(branchId)}`)
      .then(async (res) =>
        res.ok
          ? ((await res.json()) as Array<{ id: string; name: string }>)
          : [],
      )
      .then((items) => {
        if (active) setDepartments(Array.isArray(items) ? items : []);
      })
      .catch(() => {
        if (active) setDepartments([]);
      });
    return () => {
      active = false;
    };
  }, [branchId]);

  function transfer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void request.call(
      'transfer',
      `/api/employees/${employee.id}/transfer`,
      'POST',
      { branchId, departmentId: departmentId || null },
      t.transferred,
      t.transferError,
    );
  }

  function changeBranch(next: string) {
    setBranchId(next);
    setDepartmentId('');
  }

  return {
    branchId,
    departmentId,
    departments,
    setDepartmentId,
    changeBranch,
    transfer,
  };
}

/** Employment-status state and status change handler. */
function useEmployeeStatus(
  employee: EmployeeListItem,
  request: ReturnType<typeof useEmployeeRequest>,
  t: EmployeeCopy,
) {
  const [status, setStatus] = useState(employee.status);
  const [reason, setReason] = useState('');

  async function changeStatus(next: string) {
    const saved = await request.call(
      `status-${next}`,
      `/api/employees/${employee.id}/status`,
      'POST',
      { status: next, ...(reason.trim() ? { reason: reason.trim() } : {}) },
      t.statusUpdated,
      t.statusError,
    );
    if (saved) setStatus(next);
  }

  return { status, reason, setReason, changeStatus };
}

/** Drawer body composed from the profile, transfer, and status sections. */
function EmployeeDrawerContent({
  branches,
  messages,
  request,
  profile,
  placement,
  status,
}: {
  branches: BranchListItem[];
  messages: Messages;
  request: ReturnType<typeof useEmployeeRequest>;
  profile: ReturnType<typeof useEmployeeProfile>;
  placement: ReturnType<typeof useEmployeeTransfer>;
  status: ReturnType<typeof useEmployeeStatus>;
}) {
  const t = messages.employees;
  return (
    <div className="employee-drawer">
      <EmployeeProfileSection
        profile={profile.profile}
        setProfile={profile.setProfile}
        pending={request.pending}
        onSubmit={profile.saveProfile}
        t={t}
      />
      <EmployeeTransferSection
        branchId={placement.branchId}
        departmentId={placement.departmentId}
        branches={branches}
        departments={placement.departments}
        pending={request.pending}
        onBranchChange={placement.changeBranch}
        onDepartmentChange={placement.setDepartmentId}
        onSubmit={placement.transfer}
        messages={messages}
      />
      <EmployeeStatusSection
        status={status.status}
        reason={status.reason}
        pending={request.pending}
        onReasonChange={status.setReason}
        onChangeStatus={status.changeStatus}
        t={t}
      />
      <FormFeedback error={request.error} success={request.notice} />
    </div>
  );
}

/** Drawer trigger and state coordinator for editing, transferring, or toggling an employee. */
export function EmployeeActions({
  employee,
  branches,
}: {
  employee: EmployeeListItem;
  branches: BranchListItem[];
}) {
  const { messages } = useI18n();
  const t = messages.employees;
  const request = useEmployeeRequest(messages);
  const profile = useEmployeeProfile(employee, request, t);
  const placement = useEmployeeTransfer(employee, request, t);
  const status = useEmployeeStatus(employee, request, t);

  return (
    <ActionDrawer
      trigger={t.manage}
      title={employee.fullName}
      description={
        <>
          {t.manageHint} <bdi>{employee.employeeNumber}</bdi>
        </>
      }
      closeLabel={messages.common.close}
    >
      <EmployeeDrawerContent
        branches={branches}
        messages={messages}
        request={request}
        profile={profile}
        placement={placement}
        status={status}
      />
    </ActionDrawer>
  );
}
