'use client';

import { useState } from 'react';
import type { WitnessEvidence, WitnessRecord } from '@nawba/shared';
import { Button } from '@/components/ui/button';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel';
import { interpolate } from '@/lib/i18n/interpolate';
import type { WitnessOwner } from '@/lib/witness/store';
import { downloadJson } from '../ledger/download';
import { alarmCopy } from './alarm-copy';
import { showDate, type WitnessDisplay } from './display';

/** Files to keep elsewhere, and the way out once the company has explained. */
export function EvidencePanel({
  owner,
  record,
  display,
}: {
  owner: WitnessOwner;
  record: WitnessRecord;
  display: WitnessDisplay;
}) {
  const { t } = display;
  return (
    <Panel>
      <PanelHeader title={t.evidence} description={t.evidenceHint} />
      <PanelBody className="ledger-body">
        {record.conflict ? (
          <>
            <EvidenceRow evidence={record.conflict} display={display} />
            <StartAgain owner={owner} display={display} />
          </>
        ) : null}
        {record.past.length > 0 ? (
          <details>
            <summary>{t.archived}</summary>
            {record.past.map((evidence) => (
              <EvidenceRow
                key={evidence.detectedAt}
                evidence={evidence}
                display={display}
              />
            ))}
          </details>
        ) : null}
      </PanelBody>
    </Panel>
  );
}

function EvidenceRow({
  evidence,
  display,
}: {
  evidence: WitnessEvidence;
  display: WitnessDisplay;
}) {
  const alarm = alarmCopy[display.locale];
  const { kind, detectedAt } = evidence;
  const day = detectedAt.slice(0, 10);
  return (
    <div className="witness-evidence">
      <div>
        <strong>{alarm.kinds[kind].title}</strong>
        <p className="witness-note">
          {interpolate(display.t.detected, { date: showDate(detectedAt, display) })}
        </p>
      </div>
      <Button
        variant="primary"
        onClick={() => downloadJson(`nawba-evidence-${day}.json`, evidence)}
      >
        {alarm.download}
      </Button>
    </div>
  );
}

/** Two steps, because the alarm disappears from the other pages. */
function StartAgain({
  owner,
  display: { t },
}: {
  owner: WitnessOwner;
  display: WitnessDisplay;
}) {
  const [asked, setAsked] = useState(false);
  const [failed, setFailed] = useState(false);

  async function confirm() {
    try {
      const { trustAgain } = await import('@/lib/witness/watch');
      await trustAgain(owner);
    } catch {
      setFailed(true);
    }
  }

  return (
    <div>
      <p className="witness-note">{t.againHint}</p>
      <div className="ledger-actions">
        {asked ? (
          <>
            <Button variant="danger" onClick={confirm}>
              {t.againConfirm}
            </Button>
            <Button onClick={() => setAsked(false)}>{t.cancel}</Button>
          </>
        ) : (
          <Button onClick={() => setAsked(true)}>{t.again}</Button>
        )}
      </div>
      {failed ? (
        <p className="alert alert-danger" role="alert">
          {t.offline}
        </p>
      ) : null}
    </div>
  );
}
