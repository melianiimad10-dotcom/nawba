'use client';

import type { RollCallPerson } from '@nawba/shared';
import { Button } from '@/components/ui/button';
import { AbsenceForm } from './absence-form';
import { fill, type RollCallCopy } from './copy';

export interface PersonContext {
  t: RollCallCopy;
  date: string;
  open: boolean;
  ownId: string | null;
  /** Group or number shown under the name. */
  detail: (person: RollCallPerson) => string;
  time: (iso: string) => string;
}

function PersonName({ person, context }: { person: RollCallPerson; context: PersonContext }) {
  const { absence } = person;
  const { t } = context;
  return (
    <div className="roll-name">
      <strong>
        <bdi>{person.name}</bdi>
      </strong>
      <span>{context.detail(person)}</span>
      {absence ? (
        <span className="roll-reason">
          {t.reasons[absence.reason]}
          {' · '}
          {absence.justified ? t.justified : t.unjustified}
          {absence.note ? <bdi className="roll-note">{absence.note}</bdi> : null}
        </span>
      ) : null}
    </div>
  );
}

export interface MissingRowProps {
  person: RollCallPerson;
  context: PersonContext;
  editing: boolean;
  /** Tapped, still possible to cancel. */
  held: boolean;
  sending: boolean;
  onPresent: () => void;
  onCancel: () => void;
  onEdit: () => void;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

/** One missing person: a tap marks them present, another says why they are not. */
export function MissingRow(props: MissingRowProps) {
  const { person, context, editing, held, sending } = props;
  const { t, open, date } = context;
  const noteLabel = person.absence ? t.edit : open ? t.absent : t.reason;
  return (
    <li className="roll-row" data-held={held || sending || undefined}>
      <PersonName person={person} context={context} />
      {person.id === context.ownId ? (
        <p className="roll-state">{t.own}</p>
      ) : held || sending ? (
        <div className="roll-actions">
          <span role="status">{sending ? t.sending : t.recording}</span>
          {held ? (
            <Button size="lg" onClick={props.onCancel} aria-label={`${t.undo} : ${person.name}`}>
              {t.undo}
            </Button>
          ) : null}
        </div>
      ) : editing ? null : (
        <div className="roll-actions">
          {open ? (
            <Button
              size="lg"
              variant="primary"
              onClick={props.onPresent}
              aria-label={`${t.present} : ${person.name}`}
            >
              {t.present}
            </Button>
          ) : null}
          <Button size="lg" onClick={props.onEdit} aria-label={`${noteLabel} : ${person.name}`}>
            {noteLabel}
          </Button>
        </div>
      )}
      {editing ? (
        <AbsenceForm
          person={person}
          date={date}
          t={t}
          onClose={props.onClose}
          onSaved={props.onSaved}
        />
      ) : null}
    </li>
  );
}

/** A closed list: present, expected later, or not expected. */
export function PeopleList({
  expanded = false,
  title,
  people,
  context,
}: {
  expanded?: boolean;
  title: string;
  people: RollCallPerson[];
  context: PersonContext;
}) {
  const { t, time } = context;
  if (people.length === 0) return null;
  const stateOf = ({ state, arrivedAt }: RollCallPerson) => {
    if (!arrivedAt) return t.states[state];
    if (state === 'off' || state === 'on_leave')
      return fill(t.unexpected, { time: time(arrivedAt) });
    return `${t.states[state]}, ${fill(t.arrived, { time: time(arrivedAt) })}`;
  };
  return (
    <details className="roll-list" open={expanded}>
      <summary>
        {title} <b>{people.length}</b>
      </summary>
      <ul>
        {people.map((person) => (
          <li key={person.id} data-state={person.state}>
            <PersonName person={person} context={context} />
            <span className="roll-state">{stateOf(person)}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}
