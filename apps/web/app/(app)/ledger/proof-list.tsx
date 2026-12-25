'use client';

import type { LedgerProof, LedgerProofPage } from '@nawba/shared';
import { Download, ShieldCheck } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel';
import { formatDateTime } from '@/lib/format';
import { interpolate } from '@/lib/i18n/interpolate';
import { downloadJson } from './download';
import type { LedgerDisplay } from './format-change';
import { ChangeList } from './verdict';

/** The signed-in employee's own events, each with its downloadable proof. */
export function ProofList({
  proofs,
  display,
}: {
  proofs: LedgerProofPage | null;
  display: LedgerDisplay;
}) {
  const { t } = display;
  return (
    <Panel>
      <PanelHeader title={t.mine} description={t.mineHint} />
      <PanelBody className="ledger-body">
        {proofs === null ? (
          <p className="alert alert-danger" role="alert">
            {t.mineError}
          </p>
        ) : proofs.total === 0 ? (
          <EmptyState
            icon={<ShieldCheck size={22} aria-hidden="true" />}
            title={t.mineEmpty}
          />
        ) : (
          <>
            <ul className="ledger-list">
              {proofs.items.map((proof) => (
                <ProofRow key={proof.seq} proof={proof} display={display} />
              ))}
            </ul>
            <ProofPager proofs={proofs} display={display} />
          </>
        )}
      </PanelBody>
    </Panel>
  );
}

function ProofRow({
  proof,
  display,
}: {
  proof: LedgerProof;
  display: LedgerDisplay;
}) {
  const { t, locale, timeZone } = display;
  const { status, changes } = proof.check;
  return (
    <li className="ledger-proof">
      <div>
        <strong>{(proof.type && t.types[proof.type]) ?? proof.type}</strong>
        <span className="muted">
          {formatDateTime(proof.occurredAt, timeZone, locale)}
        </span>
        <span className="ledger-badges">
          <Badge tone={status === 'valid' ? 'success' : 'danger'} dot>
            {t.checks[status].title}
          </Badge>
          {proof.backfilled ? <Badge>{t.existedBefore}</Badge> : null}
        </span>
        <ChangeList changes={changes} display={display} />
      </div>
      {proof.receipt ? (
        <Button
          size="sm"
          leadingIcon={<Download size={15} aria-hidden="true" />}
          onClick={() =>
            downloadJson(`nawba-receipt-${proof.seq}.json`, proof.receipt)
          }
        >
          {t.receipt}
        </Button>
      ) : (
        <span className="muted">{t.noReceipt}</span>
      )}
    </li>
  );
}

function ProofPager({
  proofs,
  display,
}: {
  proofs: LedgerProofPage;
  display: LedgerDisplay;
}) {
  const { t } = display;
  const { page } = proofs;
  const pages = Math.ceil(proofs.total / proofs.pageSize);
  if (pages <= 1 && page === 1) return null;
  return (
    <nav className="ledger-actions" aria-label={t.mine}>
      {page > 1 ? (
        <ButtonLink
          size="sm"
          href={`/ledger?page=${Math.min(page - 1, pages)}`}
        >
          {t.previous}
        </ButtonLink>
      ) : null}
      <span className="muted">{interpolate(t.page, { page, pages })}</span>
      {page < pages ? (
        <ButtonLink size="sm" href={`/ledger?page=${page + 1}`}>
          {t.next}
        </ButtonLink>
      ) : null}
    </nav>
  );
}
