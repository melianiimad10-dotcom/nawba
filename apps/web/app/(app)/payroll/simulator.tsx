'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { resolvePayrollRules } from '@nawba/shared/dist/payroll';
import { Panel, PanelHeader } from '@/components/ui/panel';
import type { Locale } from '@/lib/i18n/locales';
import { ModeSwitch, SalaryField, SalarySlider } from './simulator-control';
import { simulatorCopy } from './simulator-copy';
import { DeductionCurve } from './simulator-curve';
import { PartDetail } from './simulator-detail';
import { PayDiagram } from './simulator-diagram';
import { buildFlow, simulate, type FlowKey, type FlowMode } from './simulator-flow';
import { describePart } from './simulator-text';
import './simulator.css';

const HIGHEST = 20_000_000;
const EASE_MS = 180;

/** Moves a number to its target in a short, even step. Shapes only, never text. */
function useEased(target: number): number {
  const [value, setValue] = useState(target);
  const shown = useRef(target);
  useEffect(() => {
    const from = shown.current;
    if (from === target) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now();
    let frame = 0;
    const draw = (time: number) => {
      const done = still ? 1 : Math.min(1, Math.max(0, (time - start) / EASE_MS));
      shown.current = Math.round(from + (target - from) * (1 - (1 - done) ** 2));
      setValue(shown.current);
      if (done < 1) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return value;
}

function useWidth() {
  const element = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!element.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(element.current);
    return () => observer.disconnect();
  }, []);
  return { element, width };
}

/** Where a gross salary goes, for the employee and for the employer. */
export function SalarySimulator({
  initial,
  month,
  locale,
}: {
  /** Starting gross salary, in centimes. */
  initial: number;
  month: string;
  locale: Locale;
}) {
  const t = simulatorCopy[locale];
  const low = resolvePayrollRules(month).rules.minimumWage.monthly;
  const [gross, setGross] = useState(Math.min(Math.max(initial, low), HIGHEST));
  const [mode, setMode] = useState<FlowMode>('employee');
  const [hovered, setHovered] = useState<FlowKey | null>(null);
  const [pinned, setPinned] = useState<FlowKey | null>(null);
  const diagram = useWidth();
  const curve = useWidth();
  const moving = useEased(gross);

  const simulation = useMemo(() => simulate(gross, month), [gross, month]);
  const flow = useMemo(() => buildFlow(simulation, mode), [simulation, mode]);
  const shapes = useMemo(() => buildFlow(simulate(moving, month), mode), [moving, month, mode]);
  const amounts = new Map(flow.columns.flat().map(({ key, amount }) => [key, amount]));
  // A part can vanish with the salary or the point of view.
  const known = (key: FlowKey | null) => (key && amounts.has(key) ? key : null);
  const active = known(hovered) ?? known(pinned);
  const describe = (key: FlowKey) =>
    describePart(key, amounts.get(key) ?? 0, { simulation, mode, total: flow.total, locale });
  const pin = useCallback((key: FlowKey) => setPinned((now) => (now === key ? null : key)), []);
  const amount = { gross, low, high: HIGHEST, locale, onGross: setGross };
  return (
    <Panel className="pay-sim">
      <PanelHeader
        title={t.title}
        description={t.hint}
        actions={<ModeSwitch mode={mode} locale={locale} onMode={setMode} />}
      />
      <div className="pay-sim-diagram" ref={diagram.element}>
        {diagram.width > 0 ? (
          <PayDiagram
            flow={shapes}
            width={diagram.width}
            onHover={setHovered}
            onPin={pin}
            {...{ locale, active, pinned, describe }}
          />
        ) : null}
      </div>
      <div className="pay-sim-lower">
        <div className="pay-sim-salary">
          <SalaryField {...amount} />
          <div ref={curve.element}>
            {curve.width > 0 ? (
              <DeductionCurve width={curve.width} {...{ gross, low, month, mode, locale }} high={HIGHEST} />
            ) : null}
            <SalarySlider {...amount} />
          </div>
        </div>
        <PartDetail
          // Only on request: these lines would push the page down on hover.
          steps={active === 'irg' && pinned === 'irg'}
          text={describe(active ?? 'net')}
          simulation={simulation}
          locale={locale}
        />
      </div>
    </Panel>
  );
}
