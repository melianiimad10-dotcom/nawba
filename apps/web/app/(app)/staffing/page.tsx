import type { BranchListItem, FairnessDto, ShiftDto } from '@nawba/shared';
import { redirect } from 'next/navigation';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Panel } from '@/components/ui/panel';
import { apiFetch } from '@/lib/api';
import { getI18n } from '@/lib/i18n/server';
import { canManageShifts } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { BranchPicker } from './branch-picker';
import { staffingCopy } from './copy';
import { StaffingForm } from './staffing-form';
import './staffing.css';

/** What would be missing if some people were away. Nothing is stored. */
export default async function StaffingPage({
  searchParams,
}: {
  searchParams: Promise<{ branch?: string }>;
}) {
  const [user, token, { locale }, query] = await Promise.all([
    requireUser(),
    getSessionToken(),
    getI18n(),
    searchParams,
  ]);
  if (!canManageShifts(user)) redirect('/dashboard');
  const t = staffingCopy[locale];
  const load = <T,>(path: string) => apiFetch<T>(path, {}, token).catch(() => null);
  const branches = await load<BranchListItem[]>('/api/branches');
  const branch =
    branches?.find(({ id }) => id === query.branch) ??
    branches?.find(({ id }) => id === user.branchId) ??
    branches?.[0];
  // The fairness figures already list the active people of the branch.
  const [fairness, shifts] = branch
    ? await Promise.all([
        load<FairnessDto>(`/api/shifts/fairness?branchId=${branch.id}`),
        load<ShiftDto[]>(`/api/shifts?branchId=${branch.id}`),
      ])
    : [null, null];
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: user.timezone }).format(
    new Date(),
  );
  return (
    <div className="stack">
      <PageHeader title={t.title} description={t.intro} />
      {branches && branches.length > 1 && branch ? (
        <BranchPicker branches={branches} current={branch.id} label={t.branch} />
      ) : null}
      {!branch || !fairness || !shifts ? (
        <p className="alert alert-danger" role="alert">
          {t.load}
        </p>
      ) : fairness.rows.length === 0 ? (
        <Panel>
          <EmptyState title={t.empty} />
        </Panel>
      ) : (
        <StaffingForm
          key={branch.id}
          branchId={branch.id}
          people={fairness.rows}
          shifts={shifts.filter(({ effectiveTo }) => !effectiveTo || effectiveTo >= today)}
          today={today}
          locale={locale}
          t={t}
        />
      )}
    </div>
  );
}
