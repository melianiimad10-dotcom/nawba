import { addRotaDays, type SwapDto } from '@nawba/shared';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/ui/page-header';
import { apiFetch } from '@/lib/api';
import { getI18n } from '@/lib/i18n/server';
import { canManageShifts } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { swapsCopy } from './copy';
import { groupSwaps } from './model';
import { SwapForm } from './swap-form';
import { SwapList } from './swap-list';
import './swaps.css';

/** Requests between colleagues, and for a manager those waiting for a decision. */
export default async function SwapsPage() {
  const [user, token, { locale }] = await Promise.all([
    requireUser(),
    getSessionToken(),
    getI18n(),
  ]);
  const manages = canManageShifts(user);
  if (!manages && !user.employeeId) redirect('/dashboard');
  const t = swapsCopy[locale];
  const swaps = await apiFetch<SwapDto[]>('/api/swaps', {}, token).catch(() => null);
  const { decide, answer, mine } = groupSwaps(swaps ?? []);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: user.timezone }).format(
    new Date(),
  );
  const list = { locale, t };
  return (
    <div className="stack">
      <PageHeader title={t.title} description={t.subtitle} />
      {swaps ? (
        <>
          {manages ? (
            <SwapList title={t.decide} empty={t.decideEmpty} swaps={decide} {...list} />
          ) : null}
          <SwapList title={t.answer} swaps={answer} {...list} />
          {user.employeeId ? (
            <>
              <SwapForm firstDay={addRotaDays(today, 1)} {...list} />
              <SwapList title={t.mine} empty={t.mineEmpty} swaps={mine} {...list} />
            </>
          ) : null}
        </>
      ) : (
        <p className="alert alert-danger" role="alert">
          {t.load}
        </p>
      )}
    </div>
  );
}
