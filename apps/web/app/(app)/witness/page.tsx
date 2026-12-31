import type { WitnessStatus } from '@nawba/shared';
import { PageHeader } from '@/components/ui/page-header';
import { apiFetch } from '@/lib/api';
import { getI18n } from '@/lib/i18n/server';
import { getSessionToken, requireUser } from '@/lib/session';
import '../ledger/ledger.css';
import { witnessCopy } from './copy';
import './witness.css';
import { WitnessView } from './witness-view';

/** What this phone keeps, and how to compare it with a colleague's. */
export default async function WitnessPage() {
  const [user, token, { locale }] = await Promise.all([
    requireUser(),
    getSessionToken(),
    getI18n(),
  ]);
  const t = witnessCopy[locale];
  const status = await apiFetch<WitnessStatus>(
    '/api/witness/status',
    {},
    token,
  ).catch(() => null);
  return (
    <div className="stack">
      <PageHeader title={t.title} description={t.intro} />
      <WitnessView
        owner={{ userId: user.id, organizationId: user.organizationId }}
        isEmployee={Boolean(user.employeeId)}
        status={status}
        display={{ t, locale, timezone: user.timezone }}
      />
    </div>
  );
}
