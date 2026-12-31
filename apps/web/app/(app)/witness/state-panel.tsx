'use client';

import { useState } from 'react';
import type { WitnessRecord, WitnessStatus } from '@nawba/shared';
import { Button } from '@/components/ui/button';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel';
import { interpolate } from '@/lib/i18n/interpolate';
import type { WitnessOwner } from '@/lib/witness/store';
import { Verdict } from '../ledger/verdict';
import { alarmCopy } from './alarm-copy';
import { describeState } from './model';
import { showDate, type WitnessDisplay } from './display';

type Notice = { tone: 'success' | 'danger'; text: string } | null;

/** Ask for the latest own punch and check it against the kept state. */
async function checkOwnPunch(
  record: WitnessRecord,
  display: WitnessDisplay,
): Promise<Notice> {
  const { t } = display;
  const { head } = record.kept!;
  const [{ holdsEntry }, { fetchOwnEntry }] = await Promise.all([
    import('@nawba/shared/dist/witness'),
    import('@/lib/witness/server'),
  ]);
  const entry = await fetchOwnEntry(head.size);
  if (!entry) return { tone: 'success', text: t.ownNone };
  if (!holdsEntry(head, entry)) return { tone: 'danger', text: t.ownBad };
  const date = showDate(entry.payload.split('\n')[8], display);
  return { tone: 'success', text: interpolate(t.ownGood, { date }) };
}

async function checkNow(
  owner: WitnessOwner,
  { t }: WitnessDisplay,
): Promise<Notice> {
  const { watchRegister } = await import('@/lib/witness/watch');
  const result = await watchRegister(owner, true);
  if (result === 'offline') return { tone: 'danger', text: t.offline };
  if (result === 'account_changed') return { tone: 'danger', text: t.account };
  return null;
}

/** One sentence about this phone, then three figures. */
export function StatePanel({
  owner,
  record,
  isEmployee,
  status,
  display,
}: {
  owner: WitnessOwner;
  record: WitnessRecord | null | undefined;
  isEmployee: boolean;
  status: WitnessStatus | null;
  display: WitnessDisplay;
}) {
  const { t, locale } = display;
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  async function run(action: () => Promise<Notice>) {
    setPending(true);
    setNotice(null);
    const failed: Notice = { tone: 'danger', text: t.offline };
    setNotice(await action().catch(() => failed));
    setPending(false);
  }

  const state = describeState(record, Date.now());
  const kept = record?.kept;
  const alarm = record?.conflict && alarmCopy[locale].kinds[record.conflict.kind];
  const date = kept
    ? showDate(state.kind === 'stale' ? kept.checkedAt : kept.since, display)
    : '';
  return (
    <Panel>
      <PanelHeader title={t.state} />
      <PanelBody className="ledger-body">
        {alarm ? (
          <Verdict tone="danger" title={alarm.title} text={alarm.text} />
        ) : state.kind === 'loading' ? (
          <p role="status">{t.loading}</p>
        ) : (
          <Verdict
            tone={state.tone}
            title={interpolate(t[state.kind], { date })}
            text={t[`${state.kind}Hint`]}
          />
        )}
        <Figures {...{ record, status, display }} />
        <Reports status={status} display={display} />
        <div className="ledger-actions">
          {record && !record.conflict ? (
            <Button
              variant="primary"
              loading={pending}
              onClick={() => run(() => checkNow(owner, display))}
            >
              {t.check}
            </Button>
          ) : null}
          {record && kept && isEmployee ? (
            <Button
              disabled={pending}
              onClick={() => run(() => checkOwnPunch(record, display))}
            >
              {t.own}
            </Button>
          ) : null}
        </div>
        {notice ? (
          <p
            className={`alert alert-${notice.tone}`}
            role={notice.tone === 'danger' ? 'alert' : 'status'}
          >
            {notice.text}
          </p>
        ) : null}
      </PanelBody>
    </Panel>
  );
}

function Figures({
  record,
  status,
  display,
}: {
  record: WitnessRecord | null | undefined;
  status: WitnessStatus | null;
  display: WitnessDisplay;
}) {
  const { t } = display;
  const kept = record?.kept;
  return (
    <dl className="ledger-facts">
      {kept ? (
        <>
          <div>
            <dt>{t.since}</dt>
            <dd>{showDate(kept.since, display)}</dd>
          </div>
          <div>
            <dt>{t.entries}</dt>
            <dd>{kept.head.size}</dd>
          </div>
          <div>
            <dt>{t.checked}</dt>
            <dd>{showDate(kept.checkedAt, display)}</dd>
          </div>
        </>
      ) : null}
      {status ? (
        <div>
          <dt>{interpolate(t.colleagues, { days: status.days })}</dt>
          <dd>{status.colleagues}</dd>
          <dd className="witness-note">{t.colleaguesHint}</dd>
        </div>
      ) : null}
    </dl>
  );
}

/** Administrators learn that a phone reported something, not whose. */
function Reports({
  status,
  display,
}: {
  status: WitnessStatus | null;
  display: WitnessDisplay;
}) {
  const { t } = display;
  if (!status?.conflicts) return null;
  const { phones, lastAt } = status.conflicts;
  if (!lastAt) return <p className="witness-note">{t.noConflicts}</p>;
  return (
    <p className="alert alert-danger" role="alert">
      {interpolate(t.conflicts, { n: phones, date: showDate(lastAt, display) })}
    </p>
  );
}
