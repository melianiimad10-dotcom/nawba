'use client';

import type { ReactNode } from 'react';
import type { Locale } from '@/lib/i18n/locales';
import { presenceCopy } from './copy';
import type { Selection, SortKey } from './model';
import { GROUPS, type StateGroup } from './state';

export type RangePreset = 'day' | 'work' | 'recent';

interface ToolbarProps {
  locale: Locale;
  branches: { id: string; name: string }[];
  selection: Selection;
  onSelection: (change: Partial<Selection>) => void;
  presets: RangePreset[];
  preset: RangePreset | null;
  onPreset: (preset: RangePreset) => void;
  onZoom: (factor: number) => void;
  onPan: (share: number) => void;
}

function Choice({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <label className="presence-choice">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {children}
      </select>
    </label>
  );
}

/** Filters, order and time range, in one row above everything they change. */
export function PresenceToolbar(props: ToolbarProps) {
  const { selection, onSelection, branches } = props;
  const t = presenceCopy[props.locale];
  return (
    <div className="presence-toolbar">
      {branches.length > 1 ? (
        <Choice
          label={t.branch}
          value={selection.branch}
          onChange={(branch) => onSelection({ branch })}
        >
          <option value="">{t.allBranches}</option>
          {branches.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Choice>
      ) : null}
      <Choice
        label={t.state}
        value={selection.group}
        onChange={(group) => onSelection({ group: group as StateGroup | '' })}
      >
        <option value="">{t.allStates}</option>
        {GROUPS.map((group) => (
          <option key={group} value={group}>
            {t.groups[group]}
          </option>
        ))}
      </Choice>
      <Choice
        label={t.sort}
        value={selection.sort}
        onChange={(sort) => onSelection({ sort: sort as SortKey })}
      >
        {(['state', 'arrival', 'name'] as const).map((key) => (
          <option key={key} value={key}>
            {t.sorts[key]}
          </option>
        ))}
      </Choice>
      <RangeControls {...props} />
    </div>
  );
}

function RangeControls({ locale, presets, preset, onPreset, onZoom, onPan }: ToolbarProps) {
  const t = presenceCopy[locale].zoom;
  // The time axis runs left to right in every language, and so do its buttons.
  const steps = [
    { label: t.back, sign: '‹', run: () => onPan(-0.5) },
    { label: t.out, sign: '−', run: () => onZoom(1 / 0.6) },
    { label: t.in, sign: '+', run: () => onZoom(0.6) },
    { label: t.forward, sign: '›', run: () => onPan(0.5) },
  ];
  return (
    <div className="presence-range" role="group" aria-label={t.label}>
      <div className="presence-presets">
        {presets.map((key) => (
          <button key={key} type="button" aria-pressed={preset === key} onClick={() => onPreset(key)}>
            {t[key]}
          </button>
        ))}
      </div>
      <div className="presence-steps" dir="ltr">
        {steps.map(({ label, sign, run }) => (
          <button key={label} type="button" aria-label={label} title={label} onClick={run}>
            {sign}
          </button>
        ))}
      </div>
    </div>
  );
}
