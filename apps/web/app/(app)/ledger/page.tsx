import {
  ledgerProofsQuerySchema,
  type LedgerProofPage,
  type LedgerPublicKey,
} from '@nawba/shared';
import { ButtonLink } from '@/components/ui/button-link';
import { PageHeader } from '@/components/ui/page-header';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel';
import { apiFetch } from '@/lib/api';
import { getLocale } from '@/lib/i18n/server';
import { hasAnyRole } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { ChainCard } from './chain-card';
import { ledgerCopy, type LedgerCopy } from './copy';
import { CopyValue } from './copy-value';
import { ProofList } from './proof-list';
import { ReceiptBox } from './receipt-box';
import './ledger.css';

/** Same roles as GET /api/ledger/verify, which enforces them. */
const AUDIT_ROLES = [
  'super_admin',
  'company_admin',
  'hr_manager',
  'accountant',
];

/** Attendance proofs: chain verification, own receipts, and receipt check. */
export default async function LedgerPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const [user, token, locale, query] = await Promise.all([
    requireUser(),
    getSessionToken(),
    getLocale(),
    searchParams,
  ]);
  const page = ledgerProofsQuerySchema.safeParse(query).data?.page ?? 1;
  // Null means "could not load" and is shown as such, never as an empty list.
  const [proofs, key] = await Promise.all([
    user.employeeId
      ? apiFetch<LedgerProofPage>(
          `/api/ledger/mine?page=${page}`,
          {},
          token,
        ).catch(() => null)
      : undefined,
    apiFetch<LedgerPublicKey>('/api/ledger/public-key').catch(() => null),
  ]);
  const t = ledgerCopy[locale];
  const display = { locale, timeZone: user.timezone, t };

  return (
    <div className="stack">
      <PageHeader title={t.title} description={t.description} />
      {hasAnyRole(user, AUDIT_ROLES) ? <ChainCard display={display} /> : null}
      {proofs !== undefined ? (
        <ProofList proofs={proofs} display={display} />
      ) : null}
      <ReceiptBox display={display} />
      <IndependentCard publicKey={key?.publicKey ?? null} t={t} />
    </div>
  );
}

function IndependentCard({
  publicKey,
  t,
}: {
  publicKey: string | null;
  t: LedgerCopy;
}) {
  return (
    <Panel>
      <PanelHeader title={t.independent} description={t.independentHint} />
      <PanelBody className="ledger-body">
        <div className="ledger-key">
          <span className="muted">{t.publicKey}</span>
          {publicKey ? (
            <CopyValue value={publicKey} t={t} />
          ) : (
            <p>{t.keyError}</p>
          )}
        </div>
        <div className="ledger-actions">
          <ButtonLink
            href="/verify-receipt.html"
            target="_blank"
            rel="noopener"
          >
            {t.openVerifier}
          </ButtonLink>
        </div>
      </PanelBody>
    </Panel>
  );
}
