import type { AlertDto, AlertsDto, BranchListItem, MyAlertDto } from '@nawba/shared';
import { redirect } from 'next/navigation';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel';
import { ApiError, apiFetch } from '@/lib/api';
import { getI18n } from '@/lib/i18n/server';
import { canManageAttendance } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { fill } from '../fairness/copy';
import { AlertFilter } from './alert-filter';
import { AlertItem, type AlertContext } from './alert-item';
import { alertsCopy, type AlertsCopy } from './copy';
import { groupAlerts, readPeriod } from './model';
import './alerts.css';

const TOO_MANY = 422;
type Loaded<T> = AlertsDto<T> | 'failed' | 'too-many';
type View = Omit<AlertContext, 'timezone'>;

function Failure({ reason, t }: { reason: 'failed' | 'too-many'; t: AlertsCopy }) {
  return (
    <p className="alert alert-danger" role="alert">
      {reason === 'too-many' ? t.tooMany : t.load}
    </p>
  );
}

function Shortened({ found, t }: { found: AlertsDto<unknown>; t: AlertsCopy }) {
  const { alerts, total } = found;
  return alerts.length < total ? (
    <p>{fill(t.shortened, { n: alerts.length, total })}</p>
  ) : null;
}

function ManagedAlerts({ found, ...view }: View & { found: Loaded<AlertDto> }) {
  const { t } = view;
  if (typeof found === 'string') return <Failure reason={found} t={t} />;
  if (found.alerts.length === 0) {
    return (
      <Panel>
        <EmptyState title={t.none} hint={t.noneHint} />
      </Panel>
    );
  }
  return (
    <>
      <Shortened found={found} t={t} />
      {groupAlerts(found.alerts).map(({ severity, alerts }) => (
        <Panel key={severity}>
          <PanelHeader title={`${t.severity[severity]} (${alerts.length})`} />
          <PanelBody>
            <ul className="alert-list">
              {alerts.map((alert) => (
                <AlertItem key={alert.key} alert={alert} timezone={found.timezone} {...view} />
              ))}
            </ul>
          </PanelBody>
        </Panel>
      ))}
    </>
  );
}

function MyAlerts({ found, ...view }: View & { found: Loaded<MyAlertDto> }) {
  const { t } = view;
  if (typeof found === 'string') return <Failure reason={found} t={t} />;
  return (
    <Panel>
      <PanelHeader title={t.mine} description={t.mineHint} />
      <PanelBody>
        <Shortened found={found} t={t} />
        {found.alerts.length === 0 ? (
          <EmptyState title={t.mineNone} />
        ) : (
          <ul className="alert-list">
            {found.alerts.map((alert) => (
              <AlertItem key={alert.key} alert={alert} timezone={found.timezone} {...view} />
            ))}
          </ul>
        )}
      </PanelBody>
    </Panel>
  );
}

/** Doubtful punches as questions: to answer for a manager, to read for each person. */
export default async function AlertsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string; branch?: string }>;
}) {
  const [user, token, { locale }, query] = await Promise.all([
    requireUser(),
    getSessionToken(),
    getI18n(),
    searchParams,
  ]);
  const manages = canManageAttendance(user);
  if (!manages && !user.employeeId) redirect('/dashboard');
  const t = alertsCopy[locale];
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: user.timezone }).format(new Date());
  const period = readPeriod(query, today);
  const load = <T,>(path: string, more = {}): Promise<Loaded<T>> =>
    apiFetch<AlertsDto<T>>(`${path}?${new URLSearchParams({ ...period, ...more })}`, {}, token).catch(
      (error: unknown) =>
        error instanceof ApiError && error.status === TOO_MANY ? 'too-many' : 'failed',
    );
  const branches = manages
    ? await apiFetch<BranchListItem[]>('/api/branches', {}, token).catch(() => [])
    : [];
  const branch = branches.find(({ id }) => id === query.branch)?.id;
  const [managed, mine] = await Promise.all([
    manages ? load<AlertDto>('/api/alerts', branch ? { branchId: branch } : {}) : null,
    user.employeeId ? load<MyAlertDto>('/api/alerts/mine') : null,
  ]);
  const view = { period, locale, t };
  return (
    <div className="stack">
      <PageHeader title={t.title} description={t.subtitle} />
      <Panel>
        <PanelHeader title={t.principleTitle} description={t.principle} />
        <PanelBody>
          <p className="alert-open">{t.open}</p>
          {user.roles.includes('branch_manager') ? (
            <p className="alert-open">{t.otherBranch}</p>
          ) : null}
          <AlertFilter today={today} branches={branches} branch={branch} period={period} t={t} />
        </PanelBody>
      </Panel>
      {managed ? <ManagedAlerts found={managed} {...view} /> : null}
      {mine ? <MyAlerts found={mine} {...view} /> : null}
      <Panel>
        <PanelHeader title={t.deviceTitle} />
        <PanelBody>
          <ul className="alert-checks">
            {t.device.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </PanelBody>
      </Panel>
    </div>
  );
}
