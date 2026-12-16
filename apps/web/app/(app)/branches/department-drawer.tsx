'use client';

import type { FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { FormFeedback } from '@/components/ui/form-feedback';
import type { Messages } from '@/lib/i18n/types';

export interface DepartmentItem {
  id: string;
  name: string;
}

/** Creation form for a new branch department. */
function DepartmentCreateForm({
  newName,
  onNewNameChange,
  onCreate,
  pending,
  t,
}: {
  newName: string;
  onNewNameChange: (name: string) => void;
  onCreate: (event: FormEvent<HTMLFormElement>) => void;
  pending: string | null;
  t: Messages['branches'];
}) {
  return (
    <form className="form" onSubmit={onCreate}>
      <Field id="department-new" label={t.departmentName}>
        {(props) => (
          <input
            {...props}
            value={newName}
            onChange={(e) => onNewNameChange(e.target.value)}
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
          {pending === 'create' ? t.creating : t.createDepartment}
        </Button>
      </div>
    </form>
  );
}

function DepartmentRow({
  department,
  editing,
  editName,
  pending,
  onStartEdit,
  onEditNameChange,
  onSave,
  t,
}: {
  department: DepartmentItem;
  editing: boolean;
  editName: string;
  pending: string | null;
  onStartEdit: (id: string, name: string) => void;
  onEditNameChange: (name: string) => void;
  onSave: (id: string) => void;
  t: Messages['branches'];
}) {
  return (
    <li className="department-row">
      <div className="department-row-head">
        <span className="person-name">{department.name}</span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => onStartEdit(department.id, department.name)}
          disabled={pending !== null}
        >
          {t.editDepartment}
        </Button>
      </div>
      {editing ? (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            onSave(department.id);
          }}
        >
          <Field id={`department-${department.id}`} label={t.departmentName}>
            {(props) => (
              <input
                {...props}
                value={editName}
                onChange={(e) => onEditNameChange(e.target.value)}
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
              loading={pending === department.id}
              disabled={pending !== null}
            >
              {pending === department.id ? t.saving : t.saveDepartment}
            </Button>
          </div>
        </form>
      ) : null}
    </li>
  );
}

/** Lists branch departments with inline rename forms and a creation form. */
export function DepartmentDrawerContent({
  departments,
  editingId,
  editName,
  newName,
  pending,
  notice,
  error,
  onStartEdit,
  onEditNameChange,
  onSave,
  onNewNameChange,
  onCreate,
  t,
}: {
  departments: DepartmentItem[];
  editingId: string | null;
  editName: string;
  newName: string;
  pending: string | null;
  notice: string | null;
  error: string | null;
  onStartEdit: (id: string, name: string) => void;
  onEditNameChange: (name: string) => void;
  onSave: (id: string) => void;
  onNewNameChange: (name: string) => void;
  onCreate: (event: FormEvent<HTMLFormElement>) => void;
  t: Messages['branches'];
}) {
  return (
    <div className="department-drawer">
      {departments.length === 0 ? (
        <p className="muted">{t.noDepartments}</p>
      ) : (
        <ul className="department-list">
          {departments.map((department) => (
            <DepartmentRow
              key={department.id}
              department={department}
              editing={editingId === department.id}
              editName={editName}
              pending={pending}
              onStartEdit={onStartEdit}
              onEditNameChange={onEditNameChange}
              onSave={onSave}
              t={t}
            />
          ))}
        </ul>
      )}
      <DepartmentCreateForm
        newName={newName}
        onNewNameChange={onNewNameChange}
        onCreate={onCreate}
        pending={pending}
        t={t}
      />
      <FormFeedback error={error} success={notice} />
    </div>
  );
}
