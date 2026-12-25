import type { BranchListItem, RollCallDto } from '@nawba/shared';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/page-header';
import { apiFetch } from '@/lib/api';
import { getI18n } from '@/lib/i18n/server';
import { canManageAttendance, canManageUsers, ownRecordToAvoid } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { rollCallCopy, type RollCallCopy } from './copy';
import { KindSetting } from './kind-setting';
import { placeLabels, type Timetable } from './model';
import { RollCall } from './roll-call';
import './roll-call.css';

/** An ordinary form: it also works before the scripts are loaded. */
function DayForm({
  date,
  today,
  branches,
  branchId,
  labels,
  t,
}: {
  date: string;
  today: string;
  branches: BranchListItem[];
  branchId: string | null;
  labels: ReturnType<typeof placeLabels>;
  t: RollCallCopy;
}) {
  return (
    <form className="roll-day roll-no-print" method="get">
      <label>
        {t.day}
        <input type="date" name="date" defaultValue={date} max={today} required />
      </label>
      {branches.length > 1 ? (
        <label>
          {labels.place}
          <select name="branch" defaultValue={branchId ?? ''}>
            <option value="">{labels.everywhere}</option>
            {branches.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <Button type="submit" size="lg">
        {t.show}
      </Button>
    </form>
  );
}

/** Who is here, who is missing: the first page for somebody new to Nawba. */
export default async function RollCallPage({
  searchParams,
}: {
  searchParams: Promise<{ branch?: string; date?: string }>;
}) {
  const [user, token, { locale }, query] = await Promise.all([
    requireUser(),
    getSessionToken(),
    getI18n(),
    searchParams,
  ]);
  if (!canManageAttendance(user)) redirect('/dashboard');
  const t = rollCallCopy[locale];
  const kind = user.organizationKind ?? 'company';
  const load = <T,>(path: string) => apiFetch<T>(path, {}, token).catch(() => null);
  const branches = (await load<BranchListItem[]>('/api/branches')) ?? [];
  const only = branches.length === 1 ? branches[0] : undefined;
  const branchId = (branches.find(({ id }) => id === query.branch) ?? only)?.id ?? null;
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: user.timezone }).format(new Date());
  const date = query.date || today;
  const params = new URLSearchParams();
  if (branchId) params.set('branchId', branchId);
  if (date !== today) params.set('date', date);
  const [roll, timetable] = await Promise.all([
    load<RollCallDto>(`/api/roll-call?${params}`),
    branchId ? load<Timetable>(`/api/roll-call/timetable?branchId=${branchId}`) : null,
  ]);
  return (
    <div className="stack roll-page">
      <PageHeader title={t.title} />
      <DayForm
        date={date}
        today={today}
        branches={branches}
        branchId={branchId}
        labels={placeLabels(kind, locale, t)}
        t={t}
      />
      {roll ? (
        <RollCall
          key={`${branchId}:${date}`}
          initial={roll}
          branchId={branchId}
          timetable={roll.open ? timetable : null}
          kind={kind}
          ownId={ownRecordToAvoid(user)}
          locale={locale}
        />
      ) : (
        <p className="alert alert-danger" role="alert">
          {t.load}
        </p>
      )}
      {canManageUsers(user) ? <KindSetting kind={kind} locale={locale} t={t} /> : null}
    </div>
  );
}
