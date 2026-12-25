import type { ReactNode } from 'react';
import type { LedgerIssue } from '@nawba/shared';
import { AlertCircle, Check } from '@/components/icons';
import { formatChange, type LedgerDisplay } from './format-change';

export type VerdictTone = 'success' | 'warning' | 'danger';

/** Result banner: the icon and title carry the meaning, not only the colour. */
export function Verdict({
  tone,
  title,
  text,
  children,
}: {
  tone: VerdictTone;
  title: string;
  text?: string;
  children?: ReactNode;
}) {
  const Icon = tone === 'success' ? Check : AlertCircle;
  return (
    <div className={`ledger-verdict ledger-verdict-${tone}`}>
      <Icon size={22} aria-hidden="true" />
      <div>
        <strong>{title}</strong>
        {text ? <p>{text}</p> : null}
        {children}
      </div>
    </div>
  );
}

/** One sentence per changed field: "Event time: recorded 08:02, now 08:45". */
export function ChangeList({
  changes,
  display,
}: {
  changes: LedgerIssue['changes'];
  display: LedgerDisplay;
}) {
  if (changes.length === 0) return null;
  return (
    <ul className="ledger-changes">
      {changes.map((change) => {
        const { label, values } = formatChange(change, display);
        return (
          <li key={change.field}>
            {label}{display.locale === 'fr' ? '\u00a0' : ''}:{' '}
            {values ? (
              <ChangeValues {...{ values, display }} />
            ) : (
              display.t.textChanged
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Fill the sentence with isolated values, so times stay readable in Arabic. */
function ChangeValues({
  values,
  display,
}: {
  values: { recorded: string; current: string };
  display: LedgerDisplay;
}) {
  return display.t.change
    .split(/(\{recorded\}|\{current\})/)
    .map((part, index) => {
      if (part === '{recorded}')
        return <bdi key={index}>{values.recorded}</bdi>;
      if (part === '{current}') {
        return (
          <strong key={index}>
            <bdi>{values.current}</bdi>
          </strong>
        );
      }
      return part;
    });
}
