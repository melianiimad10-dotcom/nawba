'use client';

import { useState, type ChangeEvent, type FormEvent } from 'react';
import type { ReceiptCheck } from '@nawba/shared';
import { Button } from '@/components/ui/button';
import { FormFeedback } from '@/components/ui/form-feedback';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel';
import { resolveApiErrorMessage } from '@/lib/api-error';
import { useI18n } from '@/lib/i18n/client';
import type { LedgerDisplay } from './format-change';
import { ChangeList, Verdict, type VerdictTone } from './verdict';

/** Larger than any receipt; avoids reading a wrong file into the page. */
const MAX_RECEIPT_BYTES = 20_000;

/** A rotated key or a hidden entry is not, by itself, a proof of fraud. */
function checkTone(status: ReceiptCheck['status']): VerdictTone {
  if (status === 'valid') return 'success';
  return status === 'unknown_key' || status === 'entry_missing' ? 'warning' : 'danger';
}

/** Compare a receipt file, or pasted text, with the server's current data. */
function useReceiptBoxState({ display }: { display: LedgerDisplay }) {
  const { t } = display;
  const { messages } = useI18n();
  const [text, setText] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [check, setCheck] = useState<ReceiptCheck | null>(null);

  // An old verdict must never stay beside new content.
  function replaceText(value: string) {
    setText(value);
    setError(null);
    setCheck(null);
  }

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const fits = file.size <= MAX_RECEIPT_BYTES;
    replaceText(fits ? await file.text() : '');
    if (!fits) setError(t.malformed);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    replaceText(text);
    setPending(true);
    try {
      const response = await fetch('/api/ledger/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: text,
      });
      if (response.ok) setCheck((await response.json()) as ReceiptCheck);
      else if (response.status === 400) setError(t.malformed);
      else {
        const { errors } = messages;
        setError(resolveApiErrorMessage(response.status, errors, errors.generic));
      }
    } catch {
      setError(messages.errors.network);
    } finally {
      setPending(false);
    }
  }

  return { check, t, submit, pending, readFile, text, replaceText, error, display };
}

export function ReceiptBox(props: Parameters<typeof useReceiptBoxState>[0]) {
  const model = useReceiptBoxState(props);
  const { check, t, submit, pending, readFile, text, replaceText, error, display } = model;
  return (
    <Panel>
      <PanelHeader title={t.check} description={t.checkHint} />
      <PanelBody>
        <form className="ledger-body" onSubmit={submit}>
          <label className="field">
            <span>{t.file}</span>
            <input type="file" accept=".json,application/json" disabled={pending} onChange={readFile} />
          </label>
          <label className="field">
            <span>{t.paste}</span>
            <textarea
              dir="ltr"
              rows={5}
              spellCheck={false}
              required
              disabled={pending}
              value={text}
              onChange={(event) => replaceText(event.target.value)}
            />
          </label>
          <div className="ledger-actions">
            <Button type="submit" variant="primary" loading={pending}>
              {t.checkAction}
            </Button>
          </div>
          <FormFeedback error={error} />
          <div role="status">
            {check ? (
              <Verdict tone={checkTone(check.status)} {...t.checks[check.status]}>
                <ChangeList changes={check.changes} display={display} />
              </Verdict>
            ) : null}
          </div>
        </form>
      </PanelBody>
    </Panel>
  );
}
