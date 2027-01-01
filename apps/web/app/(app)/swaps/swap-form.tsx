'use client';

import {
  addRotaDays,
  SWAP_MAX_DAYS,
  SWAP_MAX_DAYS_AHEAD,
  type SwapColleagueDto,
  type SwapDto,
  type SwapPreviewDto,
} from '@nawba/shared';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { FormFeedback } from '@/components/ui/form-feedback';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel';
import type { Locale } from '@/lib/i18n/types';
import { fill } from '../fairness/copy';
import type { SwapsCopy } from './copy';
import { clampEnd, shiftNames } from './model';
import { swapRequest } from './request';
import { SwapDays, SwapProblems } from './swap-days';

/** Dates, then a colleague, then the exact exchange before anything is sent. */
function useSwapDraft(firstDay: string, t: SwapsCopy) {
  const router = useRouter();

  const [period, setPeriod] = useState({ from: firstDay, to: firstDay });
  const [colleagues, setColleagues] = useState<SwapColleagueDto[] | null>(null);
  const [chosen, setChosen] = useState<SwapColleagueDto | null>(null);
  const [preview, setPreview] = useState<SwapPreviewDto | null>(null);
  const [reason, setReason] = useState('');
  const {
    pending,
    error,
    retryPreview,
    success,
    setPending,
    setError,
    setRetryPreview,
    setSuccess,
    call,
    latest,
  } = useSwapRequest(t);
  function clear() {
    setRetryPreview(false);
    latest.current += 1;
    setPending(null);
    setColleagues(null);
    setChosen(null);
    setPreview(null);
  }

  return {
    period,
    retryPreview,
    colleagues,
    chosen,
    preview,
    reason,
    setReason,
    pending,
    error,
    success,
    changeDates(from: string, to: string) {
      setPeriod({ from, to: clampEnd(from, to) });
      setError(null);
      setSuccess(null);
      clear();
    },
    async search(event: FormEvent) {
      event.preventDefault();
      if (pending === 'send') return;
      clear();
      const query = new URLSearchParams(period);
      setColleagues(await call<SwapColleagueDto[]>('search', `/colleagues?${query}`));
    },
    async choose(colleague: SwapColleagueDto) {
      setChosen(colleague);
      setPreview(null);
      const body = { ...period, colleagueId: colleague.id };
      const found = await call<SwapPreviewDto>('preview', '/preview', body);
      if (found) setPreview(found);
    },
    async send(event: FormEvent) {
      event.preventDefault();
      if (!chosen || pending || !preview || preview.problems.length) return;
      if (reason.trim().length < 3) {
        setError(t.invalidReason);
        return;
      }
      const body = { ...period, colleagueId: chosen.id, reason };
      if (!(await call<SwapDto>('send', '', body))) return;
      clear();
      setReason('');
      setSuccess(fill(t.sent, { name: chosen.name }));
      router.refresh();
    },
  };
}
type Draft = ReturnType<typeof useSwapDraft>;

function DatesForm({ draft, firstDay, t }: { draft: Draft; firstDay: string; t: SwapsCopy }) {
  const { from, to } = draft.period;
  return (
    <form className="swap-form" onSubmit={draft.search}>
      <Field id="swap-from" label={t.from}>
        {(props) => (
          <input
            {...props}
            type="date"
            disabled={draft.pending === 'send'}
            required
            min={firstDay}
            max={addRotaDays(firstDay, SWAP_MAX_DAYS_AHEAD - 1)}
            value={from}
            onChange={(event) => draft.changeDates(event.target.value, to)}
          />
        )}
      </Field>
      <Field id="swap-to" label={t.to} hint={t.toHint}>
        {(props) => (
          <input
            {...props}
            type="date"
            disabled={draft.pending === 'send'}
            required
            min={from}
            max={from ? addRotaDays(from, SWAP_MAX_DAYS - 1) : undefined}
            value={to}
            onChange={(event) => draft.changeDates(from, event.target.value)}
          />
        )}
      </Field>
      <Button type="submit" disabled={draft.pending === 'send'} loading={draft.pending === 'search'}>
        {t.search}
      </Button>
    </form>
  );
}

function ColleagueChoice({ draft, t }: { draft: Draft; t: SwapsCopy }) {
  if (!draft.colleagues) return null;
  if (draft.colleagues.length === 0) return <p>{t.noColleague}</p>;
  return (
    <fieldset className="swap-colleagues" disabled={draft.pending === 'send'}>
      <legend>{t.colleague}</legend>
      {draft.colleagues.map((colleague) => (
        <label key={colleague.id}>
          <input
            type="radio"
            name="swap-colleague"
            checked={draft.chosen?.id === colleague.id}
            onChange={() => draft.choose(colleague)}
          />
          <span>
            <strong>{colleague.name}</strong>
            <small>
              <bdi>{shiftNames(colleague, t)}</bdi>
            </small>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export function SwapForm({ firstDay, locale, t }: { firstDay: string; locale: Locale; t: SwapsCopy }) {
  const draft = useSwapDraft(firstDay, t);
  const { chosen, preview } = draft;
  const names = { requester: t.you, colleague: chosen?.name ?? '' };
  return (
    <Panel>
      <PanelHeader title={t.ask} description={t.askHint} />
      <PanelBody className="swap-steps">
        <DatesForm draft={draft} firstDay={firstDay} t={t} />
        <ColleagueChoice draft={draft} t={t} />
        {chosen && preview ? (
          <>
            {preview.days.length > 0 ? (
              <SwapDays days={preview.days} names={names} mySide="requester" locale={locale} t={t} />
            ) : null}
            <SwapProblems problems={preview.problems} names={names} locale={locale} t={t} />
            {preview.problems.length === 0 ? (
              <form className="swap-send" onSubmit={draft.send}>
                <Field id="swap-reason" label={t.reason} hint={t.reasonHint}>
                  {(props) => (
                    <input
                      {...props}
                      required
                      minLength={3}
                      maxLength={300}
                      disabled={draft.pending === 'send'}
                      value={draft.reason}
                      onChange={(event) => draft.setReason(event.target.value)}
                    />
                  )}
                </Field>
                <Button type="submit" variant="primary" loading={draft.pending === 'send'}>
                  {t.send}
                </Button>
              </form>
            ) : null}
          </>
        ) : null}
        <FormFeedback error={draft.error} success={draft.success} />
        {chosen && !preview && !draft.pending && draft.retryPreview ? (
          <Button onClick={() => draft.choose(chosen)}>{t.retryPreview}</Button>
        ) : null}
      </PanelBody>
    </Panel>
  );
}

function useSwapRequest(t: SwapsCopy) {
  // Answers to an earlier choice are ignored.
  const latest = useRef(0);
  const [pending, setPending] = useState<'search' | 'preview' | 'send' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retryPreview, setRetryPreview] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);

  async function call<T>(step: NonNullable<typeof pending>, path: string, body?: object) {
    const turn = (latest.current += 1);
    setRetryPreview(false);
    setPending(step);
    setError(null);
    setSuccess(null);
    const result = await swapRequest<T>(path, body);
    if (turn !== latest.current) return null;
    setPending(null);
    if ('data' in result) return result.data;
    const issue = result.failure;
    setRetryPreview(step === 'preview' && issue === 'failed');
    if (issue === 'conflict') setError(t.refused);
    else if (issue === 'invalid' && step !== 'search') setError(t.invalidAction);
    else if (issue === 'failed' && step === 'send') setError(t.unconfirmed);
    else setError(t[issue]);
    return null;
  }

  return {
    pending,
    error,
    retryPreview,
    success,
    setPending,
    setError,
    setRetryPreview,
    setSuccess,
    call,
    latest,
  };
}
