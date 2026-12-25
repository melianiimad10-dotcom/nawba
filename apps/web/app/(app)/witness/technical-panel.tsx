'use client';

import type { KeptState } from '@nawba/shared';
import { Button } from '@/components/ui/button';
import { Panel, PanelBody } from '@/components/ui/panel';
import { downloadJson } from '../ledger/download';
import { showDate, type WitnessDisplay } from './display';

/** Limits and figures for those who want them, folded by default. */
export function TechnicalPanel({
  kept,
  display,
}: {
  kept: KeptState | null;
  display: WitnessDisplay;
}) {
  const { t } = display;
  return (
    <Panel>
      <PanelBody className="ledger-body">
        <details>
          <summary>{t.limits}</summary>
          <ul className="witness-limits">
            {t.limitList.map((limit) => (
              <li key={limit}>{limit}</li>
            ))}
          </ul>
        </details>
        <details>
          <summary>{t.technical}</summary>
          <div className="ledger-body witness-technical">
            {kept ? (
              <>
                <dl className="ledger-body">
                  <Value label={t.root} value={kept.head.root} />
                  <Value label={t.key} value={kept.publicKey} />
                  <div>
                    <dt>{t.issued}</dt>
                    <dd>{showDate(kept.head.issuedAt, display)}</dd>
                  </div>
                </dl>
                <div className="ledger-actions">
                  <Button
                    onClick={() =>
                      downloadJson(
                        `nawba-state-${kept.head.size}.json`,
                        kept.head,
                      )
                    }
                  >
                    {t.save}
                  </Button>
                </div>
              </>
            ) : null}
            <p>{t.standalone}</p>
            <code dir="ltr">node scripts/verify-witness.mjs FILE --public-key KEY</code>
          </div>
        </details>
      </PanelBody>
    </Panel>
  );
}

function Value({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        <code dir="ltr">{value}</code>
      </dd>
    </div>
  );
}
