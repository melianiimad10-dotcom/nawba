'use client';

import type { WitnessStatus } from '@nawba/shared';
import type { WitnessOwner } from '@/lib/witness/store';
import { useWitnessRecord } from '@/lib/witness/use-record';
import { ComparePanel } from './compare-panel';
import type { WitnessDisplay } from './display';
import { EvidencePanel } from './evidence-panel';
import { StatePanel } from './state-panel';
import { TechnicalPanel } from './technical-panel';

/** The whole page depends on what this browser holds, so it renders here. */
export function WitnessView({
  owner,
  isEmployee,
  status,
  display,
}: {
  owner: WitnessOwner;
  isEmployee: boolean;
  status: WitnessStatus | null;
  display: WitnessDisplay;
}) {
  const record = useWitnessRecord(owner);
  const kept = record?.kept ?? null;
  return (
    <>
      <StatePanel {...{ owner, record, isEmployee, status, display }} />
      {record && (record.conflict || record.past.length > 0) ? (
        <EvidencePanel {...{ owner, record, display }} />
      ) : null}
      {kept ? <ComparePanel {...{ owner, display }} head={kept.head} /> : null}
      <TechnicalPanel {...{ kept, display }} />
    </>
  );
}
