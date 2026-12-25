'use server';
import { revalidatePath } from 'next/cache';
import type { PayrollRevisionView } from '@nawba/shared';
import { apiFetch, ApiError } from '@/lib/api';
import { getSessionToken } from '@/lib/session';

export async function submitPayroll(action: string, form: FormData) {
  const token = await getSessionToken();
  if (!token) return 'error';
  const revision = Number(form.get('revision'));
  const money = (key: string) => Math.round(Number(form.get(key)) * 100);
  const id = String(form.get('id') ?? '');
  if (!['draft', 'approve', 'pay'].includes(action)) return 'error';
  if (action !== 'draft' && !/^[a-f0-9-]{36}$/i.test(id)) return 'error';
  const body =
    action === 'draft'
      ? {
          employeeId: form.get('employeeId'),
          month: form.get('month'),
          revision,
          base: money('base'),
          bonus: money('bonus'),
          absence: money('absence'),
          advance: money('advance'),
          premium: Number(form.get('premium')),
          relief: form.get('relief') === 'on',
          workRate: Number(form.get('workRate')),
        }
      : action === 'pay'
        ? { revision, reference: form.get('reference') }
        : { revision };
  try {
    await apiFetch(
      action === 'draft'
        ? '/api/payroll/draft'
        : '/api/payroll/' + id + '/' + action,
      { method: 'POST', body: JSON.stringify(body) },
      token,
    );
  } catch (error) {
    return error instanceof ApiError && error.status === 409
      ? 'conflict'
      : 'error';
  }
  revalidatePath('/payroll');
  return 'saved';
}

/** Loads the stored versions of one payslip, or null when it is refused. */
export async function loadPayrollHistory(id: string) {
  const token = await getSessionToken();
  if (!token || !/^[a-f0-9-]{36}$/i.test(id)) return null;
  try {
    return await apiFetch<PayrollRevisionView[]>(
      '/api/payroll/' + id + '/history',
      {},
      token,
    );
  } catch {
    return null;
  }
}
