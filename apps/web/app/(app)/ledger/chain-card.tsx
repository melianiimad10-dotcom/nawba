'use client';

import { useState } from 'react';
import type {
  LedgerCheckpoint,
  LedgerIssue,
  LedgerVerification,
} from '@nawba/shared';
import { Download, ShieldCheck } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { FormFeedback } from '@/components/ui/form-feedback';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel';
import { formatDateTime } from '@/lib/format';
import { interpolate } from '@/lib/i18n/interpolate';
import { useMotionPaused } from '@/components/scene/live-canvas';
import { ChainView } from './chain-view';
import { CopyValue } from './copy-value';
import { downloadJson } from './download';
import type { LedgerDisplay } from './format-change';
import { ChangeList, Verdict } from './verdict';

/** Load a report; any failure is an error, never an implicit success. */
async function load<T>(path: string): Promise<T> {
  const response = await fetch(path, { cache: 'no-store' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as T;
}

/** The answer can take a few milliseconds; the scan stays visible a moment. */
const SCAN_MS = 1500;

/** Whole-chain verification for administrators, HR, and accountants. */
export function ChainCard({ display }: { display: LedgerDisplay }) {
  const { t } = display;
  const [report, setReport] = useState<LedgerVerification | null>(null);
  const [pending, setPending] = useState<'verify' | 'checkpoint' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { paused } = useMotionPaused();

  async function run(
    action: 'verify' | 'checkpoint',
    failure: string,
    task: () => Promise<void>,
  ) {
    setPending(action);
    setError(null);
    try {
      await task();
    } catch {
      setError(failure);
    } finally {
      setPending(null);
    }
  }

  const verify = () =>
    run('verify', t.notChecked, async () => {
      setReport(null);
      const [result] = await Promise.all([
        load<LedgerVerification>('/api/ledger/verify'),
        new Promise((done) => setTimeout(done, paused ? 0 : SCAN_MS)),
      ]);
      setReport(result);
    });

  const saveCheckpoint = () =>
    run('checkpoint', t.checkpointError, async () => {
      const checkpoint = await load<LedgerCheckpoint>('/api/ledger/checkpoint');
      const day = checkpoint.issuedAt.slice(0, 10);
      downloadJson(
        `nawba-checkpoint-${checkpoint.seq}-${day}.json`,
        checkpoint,
      );
    });

  return (
    <Panel>
      <PanelHeader title={t.chain} description={t.chainHint} />
      <ChainView
        report={report}
        scanning={pending === 'verify'}
        display={display}
      />
      <PanelBody className="ledger-body">
        <div className="ledger-actions">
          <Button
            variant="primary"
            loading={pending === 'verify'}
            disabled={pending !== null}
            leadingIcon={<ShieldCheck size={17} aria-hidden="true" />}
            onClick={verify}
          >
            {t.verify}
          </Button>
          <Button
            loading={pending === 'checkpoint'}
            disabled={pending !== null}
            leadingIcon={<Download size={16} aria-hidden="true" />}
            onClick={saveCheckpoint}
          >
            {t.checkpoint}
          </Button>
        </div>
        <p className="muted ledger-note">{t.checkpointHint}</p>
        <FormFeedback error={error} />
        <div role="status">
          {report ? <ChainReport report={report} display={display} /> : null}
        </div>
      </PanelBody>
    </Panel>
  );
}

function ChainReport({
  report,
  display,
}: {
  report: LedgerVerification;
  display: LedgerDisplay;
}) {
  const { t, locale, timeZone } = display;
  return (
    <div className="ledger-body ledger-report">
      <Verdict
        tone={report.ok ? 'success' : 'danger'}
        title={report.ok ? t.intact : t.altered}
        text={
          report.ok
            ? t.intactHint
            : interpolate(t.issueCount, { count: report.issueCount })
        }
      />
      <dl className="ledger-facts">
        <div>
          <dt>{t.entries}</dt>
          <dd>{report.entries}</dd>
        </div>
        <div>
          <dt>{t.checkedAt}</dt>
          <dd>{formatDateTime(report.checkedAt, timeZone, locale)}</dd>
        </div>
        {report.backfilled > 0 ? (
          <div>
            <dt>{t.backfilled}</dt>
            <dd>{report.backfilled}</dd>
          </div>
        ) : null}
        <div>
          <dt>{t.head}</dt>
          <dd>
            {report.head ? (
              <CopyValue value={report.head.hash} shortened t={t} />
            ) : (
              t.headNone
            )}
          </dd>
        </div>
      </dl>
      {report.backfilled > 0 ? (
        <p className="muted ledger-note">{t.backfilledHint}</p>
      ) : null}
      {report.issues.length > 0 ? (
        <ul className="ledger-list">
          {report.issues.map((issue, index) => (
            <IssueRow key={index} issue={issue} display={display} />
          ))}
        </ul>
      ) : null}
      {report.issueCount > report.issues.length ? (
        <p className="muted ledger-note">
          {interpolate(t.listLimited, { count: report.issues.length })}
        </p>
      ) : null}
    </div>
  );
}

function IssueRow({
  issue,
  display,
}: {
  issue: LedgerIssue;
  display: LedgerDisplay;
}) {
  const { t } = display;
  const place = [
    issue.employeeName,
    issue.seq === null ? null : interpolate(t.issueEntry, { seq: issue.seq }),
  ].filter(Boolean);
  return (
    <li>
      <strong>{t.issues[issue.kind]}</strong>
      {place.length > 0 ? (
        <span className="muted">
          <bdi>{place.join(' · ')}</bdi>
        </span>
      ) : null}
      <ChangeList changes={issue.changes} display={display} />
    </li>
  );
}
