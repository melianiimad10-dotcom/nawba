'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { BranchListItem } from '@nawba/shared';
import { Users } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { useI18n } from '@/lib/i18n/client';
import type { Messages } from '@/lib/i18n/types';
import {
  DepartmentDrawerContent,
  type DepartmentItem,
} from './department-drawer';

function departmentError(
  status: number,
  messages: Messages,
  fallback: string,
): string {
  if (status === 403) return messages.errors.forbidden;
  if (status === 400) return messages.errors.validation;
  return fallback;
}

/** Shared mutation state and request helper for department create/edit. */
function useDepartmentRequest(messages: Messages) {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function submitDepartment(
    key: string,
    url: string,
    method: 'POST' | 'PATCH',
    body: Record<string, unknown>,
    successMsg: string,
    errMsg: string,
    onDone: () => void,
  ) {
    setPending(key);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        setError(departmentError(response.status, messages, errMsg));
        return;
      }
      setNotice(successMsg);
      onDone();
      router.refresh();
    } catch {
      setError(errMsg);
    } finally {
      setPending(null);
    }
  }

  return { pending, error, notice, submitDepartment };
}

/** Draft state and create/save handlers for branch departments. */
function useDepartmentDrafts(
  request: ReturnType<typeof useDepartmentRequest>,
  t: Messages['branches'],
  organizationId: string,
  branchId: string,
) {
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void request.submitDepartment(
      'create',
      '/api/departments',
      'POST',
      { organizationId, branchId, name: newName.trim() },
      t.departmentCreated,
      t.departmentCreateError,
      () => setNewName(''),
    );
  }

  function save(id: string) {
    void request.submitDepartment(
      id,
      `/api/departments/${id}`,
      'PATCH',
      { name: editName.trim() },
      t.departmentUpdated,
      t.departmentUpdateError,
      () => setEditingId(null),
    );
  }

  function startEdit(id: string, name: string) {
    setEditingId(id);
    setEditName(name);
  }

  return {
    newName,
    setNewName,
    editingId,
    editName,
    setEditName,
    startEdit,
    create,
    save,
  };
}

/** Renders the department chips or an empty hint. */
function DepartmentChips({
  departments,
  emptyLabel,
}: {
  departments: DepartmentItem[];
  emptyLabel: string;
}) {
  if (departments.length === 0) {
    return <p className="muted">{emptyLabel}</p>;
  }
  return (
    <div className="department-chips">
      {departments.map((department) => (
        <span className="department-chip" key={department.id}>
          {department.name}
        </span>
      ))}
    </div>
  );
}

/** Branch department chips and optional drawer manager for editing departments. */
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
  const { messages } = useI18n();
  const t = messages.branches;
  const [open, setOpen] = useState(false);
  const request = useDepartmentRequest(messages);
  const draft = useDepartmentDrafts(request, t, organizationId, branch.id);

  const chips = (
    <DepartmentChips departments={departments} emptyLabel={t.noDepartments} />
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
        <DepartmentDrawerContent
          departments={departments}
          editingId={draft.editingId}
          editName={draft.editName}
          newName={draft.newName}
          pending={request.pending}
          notice={request.notice}
          error={request.error}
          onStartEdit={draft.startEdit}
          onEditNameChange={draft.setEditName}
          onSave={draft.save}
          onNewNameChange={draft.setNewName}
          onCreate={draft.create}
          t={t}
        />
      </Drawer>
    </div>
  );
}
