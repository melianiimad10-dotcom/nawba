'use client';

import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { FormFeedback } from '@/components/ui/form-feedback';
import { apiErrorMessage } from '@/lib/api-error';
import { useI18n } from '@/lib/i18n/client';
import type { BranchListItem, EmployeeListItem } from '@workforce/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import {
  EmployeeProfileFields,
  EmployeeStatusSection,
  EmployeeTransferFields,
} from './employee-action-sections';

export function EmployeeActions({
  employee,
  branches,
}: {
  employee: EmployeeListItem;
  branches: BranchListItem[];
}) {
  const router = useRouter();
  const { messages } = useI18n();
  const t = messages.employees;
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [profile, setProfile] = useState({
    fullName: employee.fullName,
    email: employee.email ?? '',
    phone: employee.phone ?? '',
    jobTitle: employee.jobTitle ?? '',
    employmentType: employee.employmentType,
  });
  const [branchId, setBranchId] = useState(employee.branch.id);
  const [departmentId, setDepartmentId] = useState(
    employee.department?.id ?? '',
  );
  const [departments, setDepartments] = useState<
    Array<{ id: string; name: string }>
  >([]);
  const [status, setStatus] = useState(employee.status);
  const [reason, setReason] = useState('');

  useEffect(() => {
    let active = true;

    if (!branchId) {
      setDepartments([]);
      return () => {
        active = false;
      };
    }

    fetch(`/api/departments?branchId=${encodeURIComponent(branchId)}`)
      .then(async (response) =>
        response.ok
          ? ((await response.json()) as Array<{
              id: string;
              name: string;
            }>)
          : [],
      )
      .then((items) => {
        if (active) {
          setDepartments(Array.isArray(items) ? items : []);
        }
      })
      .catch(() => {
        if (active) {
          setDepartments([]);
        }
      });

    return () => {
      active = false;
    };
  }, [branchId]);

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
        setError(apiErrorMessage(response.status, messages.errors, failure));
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

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    await call(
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

  async function transfer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    await call(
      'transfer',
      `/api/employees/${employee.id}/transfer`,
      'POST',
      {
        branchId,
        departmentId: departmentId || null,
      },
      t.transferred,
      t.transferError,
    );
  }

  async function changeStatus(next: string) {
    const saved = await call(
      `status-${next}`,
      `/api/employees/${employee.id}/status`,
      'POST',
      {
        status: next,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      },
      t.statusUpdated,
      t.statusError,
    );
    if (saved) setStatus(next);
  }

  const statusLabel =
    status === 'active'
      ? t.active
      : status === 'suspended'
        ? t.statusSuspended
        : status === 'terminated'
          ? t.statusTerminated
          : status;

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
        title={employee.fullName}
        description={
          <>
            {t.manageHint} <bdi>{employee.employeeNumber}</bdi>
          </>
        }
        closeLabel={messages.common.close}
      >
        <div className="employee-drawer">
          <section className="employee-drawer-section">
            <h3>{t.editTitle}</h3>
            <p className="muted">{t.editHint}</p>
            {
              <EmployeeProfileFields
                saveProfile={saveProfile}
                t={t}
                profile={profile}
                setProfile={setProfile}
                pending={pending}
              />
            }
          </section>

          <section className="employee-drawer-section">
            <h3>{t.transferTitle}</h3>
            <p className="muted">{t.transferHint}</p>
            {
              <EmployeeTransferFields
                transfer={transfer}
                t={t}
                branchId={branchId}
                setBranchId={setBranchId}
                setDepartmentId={setDepartmentId}
                branches={branches}
                departmentId={departmentId}
                messages={messages}
                departments={departments}
                pending={pending}
              />
            }
          </section>

          {
            <EmployeeStatusSection
              t={t}
              status={status}
              statusLabel={statusLabel}
              reason={reason}
              setReason={setReason}
              pending={pending}
              changeStatus={changeStatus}
            />
          }

          {notice ? (
            <p className="alert alert-success" role="status">
              {notice}
            </p>
          ) : null}
          <FormFeedback error={error} />
        </div>
      </Drawer>
    </>
  );
}
