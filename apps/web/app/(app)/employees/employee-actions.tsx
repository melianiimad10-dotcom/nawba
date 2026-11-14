'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import type {
  BranchListItem,
  EmployeeListItem,
} from '@workforce/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { useI18n } from '@/lib/i18n/client';

const employmentTypes = [
  'full_time',
  'part_time',
  'contract',
  'intern',
] as const;

function statusTone(
  status: string,
): 'success' | 'warning' | 'danger' | 'neutral' {
  if (status === 'active') return 'success';
  if (status === 'suspended') return 'warning';
  if (status === 'terminated') return 'danger';
  return 'neutral';
}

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

    fetch(
      `/api/departments?branchId=${encodeURIComponent(branchId)}`,
    )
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
        setError(
          response.status === 401
            ? messages.errors.unauthorized
            : response.status === 403
              ? messages.errors.forbidden
              : response.status === 400
                ? messages.errors.validation
                : failure,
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
          </section>

          <section className="employee-drawer-section">
            <h3>{t.transferTitle}</h3>
            <p className="muted">{t.transferHint}</p>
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
                  onChange={(event) =>
                    setDepartmentId(event.target.value)
                  }
                >
                  <option value="">
                    {messages.common.notAvailable}
                  </option>
                  {departments.map((department) => (
                    <option
                      key={department.id}
                      value={department.id}
                    >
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
                  {pending === 'transfer'
                    ? t.transferring
                    : t.transfer}
                </Button>
              </div>
            </form>
          </section>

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
                onChange={(event) =>
                  setReason(event.target.value)
                }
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
                disabled={
                  pending !== null || status === 'suspended'
                }
                onClick={() => changeStatus('suspended')}
              >
                {t.suspend}
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                loading={pending === 'status-terminated'}
                disabled={
                  pending !== null || status === 'terminated'
                }
                onClick={() => changeStatus('terminated')}
              >
                {t.terminate}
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
