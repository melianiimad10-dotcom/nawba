'use client';

import { useEffect, useState } from 'react';
import type { WitnessRecord } from '@nawba/shared';
import { readRecord, WITNESS_EVENT, type WitnessOwner } from './store';

/** Live record of this phone; undefined before reading, null if unreadable. */
export function useWitnessRecord({
  userId,
  organizationId,
}: WitnessOwner): WitnessRecord | null | undefined {
  const [record, setRecord] = useState<WitnessRecord | null>();
  useEffect(() => {
    const refresh = () => {
      try {
        setRecord(readRecord({ userId, organizationId }).record);
      } catch {
        setRecord(null);
      }
    };
    refresh();
    window.addEventListener(WITNESS_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(WITNESS_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, [userId, organizationId]);
  return record;
}
