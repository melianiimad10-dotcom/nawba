import type { BranchListItem } from '@nawba/shared';
import { redirect } from 'next/navigation';
import { Building2 } from '@/components/icons';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { apiFetch } from '@/lib/api';
import { interpolate } from '@/lib/i18n/interpolate';
import { getI18n } from '@/lib/i18n/server';
import type { Messages } from '@/lib/i18n/types';
import {
  canManageBranches,
  canManageDepartments,
  canViewEmployeeDirectory,
} from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { BranchCreateForm, BranchEditForm } from './branch-edit-form';
import { DepartmentManager } from './department-manager';
import './branches.css';

interface DepartmentItem {
  id: string;
  name: string;
}

async function loadBranchesData(
  token: string | undefined,
  errorLabel: string,
) {
  try {
    const branches = await apiFetch<BranchListItem[]>('/api/branches', {}, token);
    const departmentLists = await Promise.all(
      branches.map((branch) =>
        apiFetch<DepartmentItem[]>(
          `/api/departments?branchId=${branch.id}`,
          {},
          token,
        ).catch(() => []),
      ),
    );
    const departmentsByBranch = Object.fromEntries(
      branches.map((branch, index) => [
        branch.id,
        departmentLists[index] ?? [],
      ]),
    );
    return { branches, departmentsByBranch, error: null as string | null };
  } catch {
    return {
      branches: [] as BranchListItem[],
      departmentsByBranch: {} as Record<string, DepartmentItem[]>,
      error: errorLabel,
    };
  }
}

function BranchRow({
  branch,
  departments,
  user,
  t,
}: {
  branch: BranchListItem;
  departments: DepartmentItem[];
  user: Awaited<ReturnType<typeof requireUser>>;
  t: Messages['branches'];
}) {
  return (
    <li className="branch-row">
      <div className="branch-identity">
        <Building2 size={21} aria-hidden="true" />
        <div>
          <h2><bdi>{branch.name}</bdi></h2>
          <p className="muted"><bdi>{branch.address || t.addressMissing}</bdi></p>
        </div>
      </div>
      <div className="branch-units">
        <span>{interpolate(t.departmentCount, { count: departments.length })}</span>
        {departments.length > 0 && (
          <div className="department-chips">
            {departments.map(({ id, name }) => (
              <bdi className="department-chip" key={id}>{name}</bdi>
            ))}
          </div>
        )}
      </div>
      <div className="branch-tools">
        {canManageBranches(user) && <BranchEditForm branch={branch} />}
        {canManageDepartments(user) && (
          <DepartmentManager
            branch={branch}
            organizationId={user.organizationId}
            departments={departments}
          />
        )}
      </div>
    </li>
  );
}

export default async function BranchesPage() {
  const user = await requireUser();
  if (!canViewEmployeeDirectory(user)) {
    redirect('/dashboard');
  }
  const token = await getSessionToken();
  const { messages } = await getI18n();
  const t = messages.branches;
  const { branches, departmentsByBranch, error } = await loadBranchesData(
    token,
    t.error,
  );

  return (
    <div className="stack">
      <PageHeader
        className="branch-heading"
        title={t.title}
        description={interpolate(t.count, { count: branches.length })}
        actions={
          canManageBranches(user) ? (
            <BranchCreateForm organizationId={user.organizationId} />
          ) : undefined
        }
      />

      {error ? (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      ) : null}

      {error ? null : branches.length === 0 ? (
        <EmptyState title={t.emptyTitle} hint={t.emptyHint} />
      ) : (
        <ul className="branch-directory" aria-label={t.title}>
          {branches.map((branch) => (
            <BranchRow
              key={branch.id}
              branch={branch}
              departments={departmentsByBranch[branch.id] ?? []}
              user={user}
              t={t}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
