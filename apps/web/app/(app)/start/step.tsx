import type { ReactNode } from 'react';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button-link';
import { Panel } from '@/components/ui/panel';
import { interpolate } from '@/lib/i18n/interpolate';
import type { StartCopy } from './copy';
import type { ArrivalWays } from './load';

/** One numbered step: its question, why it matters and its real state. */
export function Step({
  title,
  why,
  state,
  tone,
  children,
}: {
  title: string;
  why: string;
  state: string;
  tone: BadgeTone;
  children: ReactNode;
}) {
  return (
    <li>
      <Panel className="start-step">
        <div className="start-step-head">
          <h2>{title}</h2>
          <Badge tone={tone}>{state}</Badge>
        </div>
        <p>{why}</p>
        {children}
      </Panel>
    </li>
  );
}

type Figure = [label: string, count: number | string | null];

/** « Classes : 4 », or a dash when the figure could not be read. */
export function Figures({ t, items }: { t: StartCopy; items: Figure[] }) {
  return (
    <ul className="start-figures">
      {items.map(([label, count]) => (
        <li key={label}>{interpolate(t.count, { label, count: count ?? '—' })}</li>
      ))}
    </ul>
  );
}

/** Three ways to record an arrival, the one that needs nothing first. */
export function Ways({ t, data, main }: { t: StartCopy; data: ArrivalWays; main: boolean }) {
  const ways: Array<{
    title: string;
    text: string;
    href: string;
    action: string;
    figure?: Figure;
  }> = [
    { title: t.rollCall, text: t.rollCallText, href: '/roll-call', action: t.rollCallAction },
    { title: t.qr, text: t.qrText, href: '/qr', action: t.qrAction, figure: [t.qrCount, data.codes] },
    {
      title: t.phone,
      text: t.phoneText,
      href: '/users',
      action: t.phoneAction,
      figure: [t.phoneCount, data.accounts],
    },
  ];
  return (
    <ul className="start-ways">
      {ways.map(({ title, text, href, action, figure }, index) => (
        <li key={href}>
          <h3>{title}</h3>
          <p>{text}</p>
          {figure ? <Figures t={t} items={[figure]} /> : null}
          <ButtonLink href={href} variant={main && index === 0 ? 'primary' : 'secondary'}>
            {action}
          </ButtonLink>
        </li>
      ))}
    </ul>
  );
}
