import type { Locale } from '@/lib/i18n/locales';
import { IrgDetail } from './irg-detail';
import { simulatorCopy } from './simulator-copy';
import type { Simulation } from './simulator-flow';
import type { FlowText } from './simulator-text';
import './payslip-lines.css';

/** Calculation of the inspected part, with the engine's numbers and its source. */
export function PartDetail({
  steps,
  text,
  simulation,
  locale,
}: {
  /** Shows the whole tax calculation. */
  steps: boolean;
  text: FlowText;
  simulation: Simulation;
  locale: Locale;
}) {
  const t = simulatorCopy[locale];
  const [source] = text.line?.sources ?? [];
  return (
    <div className="pay-part">
      <h3>{text.name}</h3>
      <p className="pay-part-amount">
        <strong>
          <bdi>{text.amount}</bdi>
        </strong>
        <span>{text.share}</span>
      </p>
      {steps ? (
        <IrgDetail detail={simulation.irg} rules={simulation.rules.irg} locale={locale} />
      ) : null}
      {text.formula ? (
        <p>
          <span>{t.formula}</span>
          <bdi className="pay-part-formula" dir="ltr">{text.formula}</bdi>
        </p>
      ) : null}
      {text.notes.map((note) => (
        <p key={note}>{note}</p>
      ))}
      {source ? (
        <p className="pay-part-source">
          <span>{t.source}</span>
          <bdi lang="fr">{source.source}</bdi>
        </p>
      ) : null}
    </div>
  );
}
