import { payrollMonth, type PayrollMonthView } from '@workforce/shared';
import { getLocale } from '@/lib/i18n/server';
import { requireUser, getSessionToken } from '@/lib/session';
import { apiFetch } from '@/lib/api';
import { PageHeader } from '@/components/ui/page-header';
import { payrollCopy } from './copy';
import { PayrollWorkspace } from './workspace';
import './payroll.css';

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
    '2026-12';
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
        description={manage ? t.scope : undefined}
        actions={
          <form>
            <label>
              {t.month}
              <input
                type="month"
                name="month"
                defaultValue={month}
                min="2026-01"
                max="2026-12"
                required
              />
            </label>
            <button>{t.open}</button>
          </form>
        }
      />
      <PayrollWorkspace
        key={month}
        {...{ data, month, manage, approve, locale, t }}
      />
    </main>
  );
}
