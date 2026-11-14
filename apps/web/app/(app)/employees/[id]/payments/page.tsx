import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/ui/page-header';
import { apiFetch, ApiError } from '@/lib/api';
import { getLocale } from '@/lib/i18n/server';
import { getSessionToken } from '@/lib/session';
import { PaymentHistory, type HistorySlip } from '../../../payroll/payment-history';

export default async function EmployeePayments({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, locale, token] = await Promise.all([params, getLocale(), getSessionToken()]);
  if (!/^[a-f\d-]{36}$/i.test(id)) notFound();
  try {
    const { employee, slips } = await apiFetch<{
      employee: { fullName: string; employeeNumber: string }; slips: HistorySlip[];
    }>('/api/payroll/employees/' + id, {}, token);
    return <div className="stack"><PageHeader title={employee.fullName} description={employee.employeeNumber} />
      <PaymentHistory slips={slips} locale={locale} /></div>;
  } catch (error) {
    if (error instanceof ApiError && [403,404].includes(error.status)) notFound();
    throw error;
  }
}
