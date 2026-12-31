'use client';

import { useState, type FormEvent } from 'react';
import { ABSENCE_REASONS, type AbsenceReason, type RollCallPerson } from '@nawba/shared';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import type { RollCallCopy } from './copy';
import { send } from './use-roll-call';

const NOTE_LENGTH = 200;

/** Why somebody is missing. What is typed here survives every refresh. */
function useAbsenceFormState({
  person,
  date,
  t,
  onClose,
  onSaved,
}: {
  person: RollCallPerson;
  date: string;
  t: RollCallCopy;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [reason, setReason] = useState<AbsenceReason>(person.absence?.reason ?? 'unknown');
  const [justified, setJustified] = useState(person.absence?.justified ?? false);
  const [note, setNote] = useState(person.absence?.note ?? '');
  const [pending, setPending] = useState(false);
  const [refused, setRefused] = useState(false);
  const arrived = person.state !== 'missing';

  async function save(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setRefused(false);
    const body = { employeeId: person.id, date, reason, justified, note };
    const saved = await send('/api/roll-call/absence', 'PUT', body);
    await onSaved();
    setPending(false);
    if (saved) onClose();
    else setRefused(true);
  }

  return {
    save,
    t,
    person,
    reason,
    setReason,
    justified,
    setJustified,
    note,
    setNote,
    arrived,
    refused,
    pending,
    onClose,
  };
}

export function AbsenceForm(props: Parameters<typeof useAbsenceFormState>[0]) {
  const model = useAbsenceFormState(props);
  const {
    save,
    t,
    person,
    reason,
    setReason,
    justified,
    setJustified,
    note,
    setNote,
    arrived,
    refused,
    pending,
    onClose,
  } = model;
  return (
    <form className="roll-form" onSubmit={save}>
      <fieldset>
        <legend>{t.why}</legend>
        <div className="roll-reasons">
          {ABSENCE_REASONS.map((value) => (
            <label key={value}>
              <input
                type="radio"
                name={`reason-${person.id}`}
                value={value}
                checked={reason === value}
                onChange={() => setReason(value)}
              />
              <span>{t.reasons[value]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="roll-check">
        <input type="checkbox" checked={justified} onChange={(event) => setJustified(event.target.checked)} />
        {t.justified}
      </label>
      <Field id={`note-${person.id}`} label={t.note} hint={t.noteHint}>
        {(props) => (
          <input
            {...props}
            value={note}
            maxLength={NOTE_LENGTH}
            autoComplete="off"
            onChange={(event) => setNote(event.target.value)}
          />
        )}
      </Field>
      {arrived ? <p role="status">{t.arrivedMeanwhile}</p> : null}
      {refused && !arrived ? (
        <p className="alert alert-danger" role="alert">
          {t.noteRefused}
        </p>
      ) : null}
      <div className="roll-actions">
        <Button type="submit" variant="primary" size="lg" loading={pending} disabled={arrived}>
          {t.save}
        </Button>
        <Button size="lg" onClick={onClose}>
          {t.close}
        </Button>
      </div>
    </form>
  );
}
