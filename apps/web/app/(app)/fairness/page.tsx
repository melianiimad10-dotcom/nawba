import type {
  BranchListItem,
  FairnessDto,
  MyFairnessDto,
  ShiftDto,
} from '@nawba/shared';
import { redirect } from 'next/navigation';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Panel } from '@/components/ui/panel';
import { apiFetch } from '@/lib/api';
import { getI18n } from '@/lib/i18n/server';
import { canManageShifts } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { BranchPicker } from './branch-picker';
import { BurdenChart } from './burden-chart';
import { fairnessCopy } from './copy';
import { nextSunday } from './model';
import { MyShare } from './my-share';
import { RotaPlanner } from './rota-planner';
import './fairness.css';

/** Who worked nights and weekends, and a proposal for the next weeks. */
export default async function FairnessPage({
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
  const manages = canManageShifts(user);
  if (!manages && !user.employeeId) redirect('/dashboard');
  const t = fairnessCopy[locale];
  const load = <T,>(path: string) => apiFetch<T>(path, {}, token).catch(() => null);
  const [branches, shifts, mine] = await Promise.all([
    manages ? load<BranchListItem[]>('/api/branches') : null,
    manages ? load<ShiftDto[]>('/api/shifts') : null,
    user.employeeId ? load<MyFairnessDto>('/api/shifts/fairness/mine') : null,
  ]);
  const branch =
    branches?.find(({ id }) => id === query.branch) ??
    branches?.find(({ id }) => id === user.branchId) ??
    branches?.[0];
  const fairness = branch
    ? await load<FairnessDto>(`/api/shifts/fairness?branchId=${branch.id}`)
    : null;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: user.timezone }).format(
    new Date(),
  );
  const first = nextSunday(today);
  const usable = (shifts ?? []).filter(
    (shift) =>
      shift.branchId === branch?.id &&
      shift.effectiveFrom <= first &&
      (!shift.effectiveTo || shift.effectiveTo >= first),
  );
  return (
    <div className="stack">
      <PageHeader title={t.title} description={t.rule} />
      {mine ? <MyShare mine={mine} locale={locale} t={t} /> : null}
      {manages && branches && branches.length > 1 && branch ? (
        <BranchPicker branches={branches} current={branch.id} t={t} />
      ) : null}
      {fairness && fairness.rows.length > 0 && branch ? (
        <>
          <BurdenChart fairness={fairness} locale={locale} t={t} />
          <RotaPlanner
            key={branch.id}
            branchId={branch.id}
            shifts={usable}
            firstDay={first}
            locale={locale}
            t={t}
          />
        </>
      ) : manages || !mine ? (
        fairness ? (
          <Panel>
            <EmptyState title={t.empty} />
          </Panel>
        ) : (
          <p className="alert alert-danger" role="alert">
            {t.load}
          </p>
        )
      ) : null}
    </div>
  );
}
