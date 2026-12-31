'use client';

import { ALERT_NOTE_MAX, type AlertPeriod, type AlertVerdictName } from '@nawba/shared';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { FormFeedback } from '@/components/ui/form-feedback';
import type { AlertsCopy } from './copy';

const VERDICTS: AlertVerdictName[] = ['explained', 'confirmed'];
/** Already concluded, or gone since the page was loaded. */
const OUTDATED = [404, 409];
const NOTE_MIN = 3;

/** One conclusion with its note. The server checks the rights again. */
function useReviewFormState({
  alertKey,
  period,
  t,
}: {
  alertKey: string;
  period: AlertPeriod;
  t: AlertsCopy;
}) {
  const router = useRouter();
  const busy = useRef(false);
  const [verdict, setVerdict] = useState<AlertVerdictName | null>(null);
  const [note, setNote] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const id = alertKey.slice(0, 12);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError(null);
    try {
      const response = await fetch('/api/alerts/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...period, key: alertKey, verdict, note }),
      });
      const outdated = OUTDATED.includes(response.status);
      if (response.ok) setSaved(true);
      else setError(outdated ? t.conflict : t.failed);
      if (response.ok || outdated) router.refresh();
    } catch {
      setError(t.failed);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return { saved, t, submit, id, verdict, setVerdict, note, setNote, pending, error };
}

export function ReviewForm(props: Parameters<typeof useReviewFormState>[0]) {
  const model = useReviewFormState(props);
  const { saved, t, submit, id, verdict, setVerdict, note, setNote, pending, error } = model;
  if (saved) return <FormFeedback success={t.saved} />;
  return (
    <form className="alert-review" onSubmit={submit}>
      <fieldset>
        <legend>{t.reviewTitle}</legend>
        {VERDICTS.map((value) => (
          <label key={value}>
            <input
              type="radio"
              name={`verdict-${id}`}
              value={value}
              required
              checked={verdict === value}
              onChange={() => setVerdict(value)}
            />
            <span>
              <strong>{t.verdict[value]}</strong>
              <small>{t.verdictHint[value]}</small>
            </span>
          </label>
        ))}
      </fieldset>
      <Field id={`note-${id}`} label={t.note} hint={t.noteHint} required>
        {(props) => (
          <textarea
            {...props}
            rows={2}
            required
            minLength={NOTE_MIN}
            maxLength={ALERT_NOTE_MAX}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        )}
      </Field>
      <p className="alert-final">{t.final}</p>
      <Button
        type="submit"
        variant="primary"
        loading={pending}
        disabled={pending || !verdict || note.trim().length < NOTE_MIN}
      >
        {t.save}
      </Button>
      <FormFeedback error={error} />
    </form>
  );
}
