'use client';

import { useState, type ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Panel, PanelHeader } from '@/components/ui/panel';
import { SegmentedControl } from '@/components/ui/segmented-control';

export type RequestsTabId =
  | 'corrections'
  | 'leave'
  | 'overtime';

export interface RequestsTab {
  id: RequestsTabId;
  label: string;
  /** null when the list could not be read. */
  count: number | null;
  content: ReactNode;
}

export function RequestsTabs({
  tabs,
  ariaLabel,
  emptyLabel,
}: {
  tabs: RequestsTab[];
  ariaLabel: string;
  emptyLabel: string;
}) {
  const firstId = tabs[0]?.id ?? 'corrections';
  const [active, setActive] = useState<RequestsTabId>(
    tabs.find((tab) => tab.count !== 0)?.id ?? firstId,
  );
  const current =
    tabs.find((tab) => tab.id === active) ?? tabs[0];

  if (!current) return null;

  return (
    <div className="stack requests-board">
      <div className="requests-tabs">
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

      <Panel>
        <PanelHeader
          title={current.label}
          actions={
            <Badge tone="neutral">{current.count ?? '—'}</Badge>
          }
        />
        {current.count === 0 ? (
          <EmptyState title={emptyLabel} />
        ) : (
          current.content
        )}
      </Panel>
    </div>
  );
}
