import type { BranchListItem } from '@workforce/shared';
import { redirect } from 'next/navigation';
import { Building2 } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { IconChip } from '@/components/ui/icon-chip';
import { PageHeader } from '@/components/ui/page-header';
import { apiFetch } from '@/lib/api';
import { interpolate } from '@/lib/i18n/interpolate';
import { getI18n } from '@/lib/i18n/server';
import {
  canManageBranches,
  canManageDepartments,
  canViewEmployeeDirectory,
} from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { BranchEditForm } from './branch-edit-form';
import { DepartmentManager } from './department-manager';

interface DepartmentItem {
  id: string;
  name: string;
}

export default async function BranchesPage() {
  const user = await requireUser();
  if (!canViewEmployeeDirectory(user)) {
    redirect('/dashboard');
  }
  const token = await getSessionToken();
  const { messages } = await getI18n();
  const t = messages.branches;

  let branches: BranchListItem[] = [];
  let departmentsByBranch: Record<string, DepartmentItem[]> = {};
  let error: string | null = null;

  try {
    branches = await apiFetch<BranchListItem[]>(
      '/api/branches',
      {},
      token,
    );

    const departmentLists = await Promise.all(
      branches.map((branch) =>
        apiFetch<DepartmentItem[]>(
          `/api/departments?branchId=${branch.id}`,
          {},
          token,
        ).catch(() => []),
      ),
    );

    departmentsByBranch = Object.fromEntries(
      branches.map((branch, index) => [
        branch.id,
        departmentLists[index] ?? [],
      ]),
    );
  } catch {
    error = t.error;
  }

  return (
    <div className="stack">
      <PageHeader
        eyebrow={t.eyebrow}
        title={t.title}
        description={interpolate(t.count, {
          count: branches.length,
        })}
        meta={
          <Badge tone="brand" dot>
            {branches.length}
          </Badge>
        }
      />

      {error ? (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      ) : null}

      {branches.length === 0 ? (
        <EmptyState
          title={t.emptyTitle}
          hint={t.emptyHint}
        />
      ) : (
        <section className="card-grid">
          {branches.map((branch) => {
            const departments =
              departmentsByBranch[branch.id] ?? [];

            return (
              <article
                key={branch.id}
                className="card branch-card"
              >
                <div className="branch-card-head">
                  <IconChip tone="brand">
                    <Building2 size={20} aria-hidden="true" />
                  </IconChip>
                  <div className="branch-card-title">
                    <p className="card-kicker">
                      {t.branchKicker}
                    </p>
                    <h2 className="card-title">
                      {branch.name}
                    </h2>
                    <p className="muted">
                      {branch.address ?? t.addressMissing}
                    </p>
                  </div>
                  <Badge tone="neutral">
                    {interpolate(t.departmentCount, {
                      count: departments.length,
                    })}
                  </Badge>
                </div>

                <div className="branch-card-actions">
                  {canManageBranches(user) ? (
                    <BranchEditForm branch={branch} />
                  ) : null}
                </div>

                <DepartmentManager
                  branch={branch}
                  organizationId={user.organizationId}
                  departments={departments}
                  canManage={canManageDepartments(user)}
                />
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
