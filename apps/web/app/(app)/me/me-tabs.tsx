'use client';

import { useState, type ReactNode } from 'react';
import { SegmentedControl } from '@/components/ui/segmented-control';

export type MeTabId =
  | 'history'
  | 'corrections'
  | 'leave'
  | 'overtime'
  | 'notifications';

export interface MeTab {
  id: MeTabId;
  label: string;
  /** null when the list could not be read. */
  count: number | null;
  content: ReactNode;
}

export function MeTabs({
  tabs,
  ariaLabel,
}: {
  tabs: MeTab[];
  ariaLabel: string;
}) {
  const firstId = tabs[0]?.id ?? 'history';
  const [active, setActive] = useState<MeTabId>(firstId);
  const current =
    tabs.find((tab) => tab.id === active) ?? tabs[0];

  if (!current) return null;

  return (
    <div className="stack me-tabs">
      <div className="me-tabs-head">
        <SegmentedControl
          options={tabs.map((tab) => ({
            value: tab.id,
            label: tab.label,
            count: tab.count ?? undefined,
          }))}
          value={active}
          onChange={(value) => setActive(value)}
          ariaLabel={ariaLabel}
        />
      </div>
      <div className="me-tab-content" key={current.id}>{current.content}</div>
    </div>
  );
}
