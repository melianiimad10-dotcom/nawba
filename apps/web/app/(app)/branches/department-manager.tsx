'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { BranchListItem } from '@workforce/shared';
import { Users } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Field } from '@/components/ui/field';
import { useI18n } from '@/lib/i18n/client';

interface DepartmentItem {
  id: string;
  name: string;
}

export function DepartmentManager({
  branch,
  organizationId,
  departments,
  canManage,
}: {
  branch: BranchListItem;
  organizationId: string;
  departments: DepartmentItem[];
  canManage: boolean;
}) {
  const router = useRouter();
  const { messages } = useI18n();
  const t = messages.branches;
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending('create');
    setError(null);
    setNotice(null);

    try {
      const response = await fetch('/api/departments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId,
          branchId: branch.id,
          name: newName.trim(),
        }),
      });

      if (!response.ok) {
        setError(
          response.status === 403
            ? messages.errors.forbidden
            : response.status === 400
              ? messages.errors.validation
              : t.departmentCreateError,
        );
        return;
      }

      setNotice(t.departmentCreated);
      setNewName('');
      router.refresh();
    } catch {
      setError(t.departmentCreateError);
    } finally {
      setPending(null);
    }
  }

  async function save(id: string) {
    setPending(id);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch(`/api/departments/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: editName.trim() }),
      });

      if (!response.ok) {
        setError(
          response.status === 403
            ? messages.errors.forbidden
            : response.status === 400
              ? messages.errors.validation
              : t.departmentUpdateError,
        );
        return;
      }

      setNotice(t.departmentUpdated);
      setEditingId(null);
      router.refresh();
    } catch {
      setError(t.departmentUpdateError);
    } finally {
      setPending(null);
    }
  }

  const chips =
    departments.length === 0 ? (
      <p className="muted">{t.noDepartments}</p>
    ) : (
      <div className="department-chips">
        {departments.map((department) => (
          <span
            className="department-chip"
            key={department.id}
          >
            {department.name}
          </span>
        ))}
      </div>
    );

  if (!canManage) {
    return <div className="branch-departments">{chips}</div>;
  }

  return (
    <div className="branch-departments">
      {chips}
      <Button
        type="button"
        variant="secondary"
        size="sm"
        leadingIcon={<Users size={16} aria-hidden="true" />}
        onClick={() => setOpen(true)}
      >
        {t.manageDepartments}
      </Button>

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title={`${branch.name} — ${t.departments}`}
        description={t.departmentsHint}
        closeLabel={messages.common.close}
      >
        <div className="department-drawer">
          {departments.length === 0 ? (
            <p className="muted">{t.noDepartments}</p>
          ) : (
            <ul className="department-list">
              {departments.map((department) => (
                <li
                  className="department-row"
                  key={department.id}
                >
                  <div className="department-row-head">
                    <span className="person-name">
                      {department.name}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditingId(department.id);
                        setEditName(department.name);
                      }}
                      disabled={pending !== null}
                    >
                      {t.editDepartment}
                    </Button>
                  </div>

                  {editingId === department.id ? (
                    <form
                      className="form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void save(department.id);
                      }}
                    >
                      <Field
                        id={`department-${department.id}`}
                        label={t.departmentName}
                      >
                        {(props) => (
                          <input
                            {...props}
                            value={editName}
                            onChange={(event) =>
                              setEditName(event.target.value)
                            }
                            required
                            minLength={2}
                          />
                        )}
                      </Field>
                      <div className="form-actions">
                        <Button
                          type="submit"
                          variant="primary"
                          size="sm"
                          loading={
                            pending === department.id
                          }
                          disabled={pending !== null}
                        >
                          {pending === department.id
                            ? t.saving
                            : t.saveDepartment}
                        </Button>
                      </div>
                    </form>
                  ) : null}
                </li>
              ))}
            </ul>
          )}

          <form className="form" onSubmit={create}>
            <Field id="department-new" label={t.departmentName}>
              {(props) => (
                <input
                  {...props}
                  value={newName}
                  onChange={(event) =>
                    setNewName(event.target.value)
                  }
                  required
                  minLength={2}
                  maxLength={120}
                />
              )}
            </Field>
            <div className="form-actions">
              <Button
                type="submit"
                variant="primary"
                size="sm"
                loading={pending === 'create'}
                disabled={pending !== null}
              >
                {pending === 'create'
                  ? t.creating
                  : t.createDepartment}
              </Button>
            </div>
          </form>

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
    </div>
  );
}
