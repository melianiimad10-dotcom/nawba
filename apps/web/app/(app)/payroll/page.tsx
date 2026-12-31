import {
  FIRST_PAYROLL_MONTH,
  LAST_PAYROLL_MONTH,
  payrollMonth,
  type PayrollMonthView,
} from '@nawba/shared';
import { getLocale } from '@/lib/i18n/server';
import { requireUser, getSessionToken } from '@/lib/session';
import { apiFetch } from '@/lib/api';
import { PageHeader } from '@/components/ui/page-header';
import { payrollCopy } from './copy';
import { SalarySimulator } from './simulator';
import { PayrollWorkspace } from './workspace';
import './payroll.css';

/** 50 000 DZD, in centimes. */
const DEFAULT_SALARY = 5_000_000;

export default async function PayrollPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const [user, token, locale, query] = await Promise.all([
    requireUser(),
    getSessionToken(),
    getLocale(),
    searchParams,
  ]);
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Algiers' })
    .format(new Date())
    .slice(0, 7);
  const month =
    payrollMonth.safeParse(query.month).data ??
    payrollMonth.safeParse(today).data ??
    FIRST_PAYROLL_MONTH;
  const data = await apiFetch<PayrollMonthView>(
    '/api/payroll?month=' + month,
    {},
    token,
  );
  const approve = user.roles.some((r) =>
    ['company_admin', 'super_admin'].includes(r),
  );
  const manage = approve || user.roles.includes('accountant');
  const t = payrollCopy[locale];
  return (
    <main className="payroll">
      <PageHeader
        title={t.title}
        description={manage ? `${t.scope} (${data.rules.id})` : undefined}
        actions={
          <form>
            <label>
              {t.month}
              <input
                type="month"
                name="month"
                defaultValue={month}
                min={FIRST_PAYROLL_MONTH}
                max={LAST_PAYROLL_MONTH}
                required
              />
            </label>
            <button>{t.open}</button>
          </form>
        }
      />
      <SalarySimulator
        key={'simulator-' + month}
        initial={manage ? DEFAULT_SALARY : (data.slips[0]?.snapshot.gross ?? DEFAULT_SALARY)}
        {...{ month, locale }}
      />
      <PayrollWorkspace
        key={month}
        {...{ data, month, manage, approve, locale, t }}
      />
    </main>
  );
}
