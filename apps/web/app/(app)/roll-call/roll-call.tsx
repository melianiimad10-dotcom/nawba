'use client';

import { searchRoll } from './search';
import { useRef, useState } from 'react';
import type { OrganizationKind, RollCallDto, RollCallPerson } from '@nawba/shared';
import { Button } from '@/components/ui/button';
import { formatDate, formatTime } from '@/lib/format';
import type { Locale } from '@/lib/i18n/locales';
import { fill, rollCallCopy, type RollCallCopy } from './copy';
import { GroupChips } from './group-chips';
import {
  chipsOf,
  countPeople,
  placeLabels,
  presumedPresent,
  rollCallCsv,
  sentences,
  viewOf,
  type RollView,
  type Timetable,
} from './model';
import { MissingRow, PeopleList, type PersonContext } from './people';
import { TimetablePanel } from './timetable-panel';
import { useRollCall, type RollCallControls } from './use-roll-call';

function download(content: string, name: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/** The one sentence to read, and how fresh it is. */
function Headline({
  view,
  controls,
  kind,
  locale,
  t,
}: {
  view: RollView;
  controls: RollCallControls;
  kind: OrganizationKind;
  locale: Locale;
  t: RollCallCopy;
}) {
  const { roll, failure } = controls;
  const [here, missing] = sentences(view.totals, kind, locale, !roll.open);
  const time = formatTime(roll.readAt, roll.timezone, locale);
  return (
    <div className="roll-headline">
      <p className="roll-date">{formatDate(roll.date, 'UTC', locale)}</p>
      <p className="roll-sentence" role="status">
        {here} {missing ? <strong data-ok={view.totals.missing === 0}>{missing}</strong> : null}
      </p>
      {view.waiting.length > 0 ? <p>{fill(t.later, { n: view.waiting.length })}</p> : null}
      <p className="roll-fresh" data-stale={failure !== null || undefined}>
        {!roll.open
          ? t.pastDay
          : failure === 'session'
            ? t.session
            : fill(failure ? t.stale : t.live, { time })}
      </p>
    </div>
  );
}

/** Marks the rest of the list present, after a confirmation. */
function MarkRest({
  people,
  total,
  controls,
  kind,
  locale,
  t,
}: {
  people: RollCallPerson[];
  total: number;
  controls: RollCallControls;
  kind: OrganizationKind;
  locale: Locale;
  t: RollCallCopy;
}) {
  const [asked, setAsked] = useState(false);
  if (people.length === 0) return null;
  if (!asked) {
    return (
      <Button size="lg" onClick={() => setAsked(true)}>
        {people.length < total ? t.markRest : t.markAll}
      </Button>
    );
  }
  return (
    <div className="roll-confirm" role="group" aria-label={t.markAll}>
      <p>
        <strong>{fill(t.confirmAll, { people: countPeople(people.length, kind, locale) })}</strong>
      </p>
      <p>{t.permanent}</p>
      <div className="roll-actions">
        <Button
          size="lg"
          variant="primary"
          autoFocus
          onClick={() => {
            setAsked(false);
            void controls.record(people.map(({ id }) => id));
          }}
        >
          {t.confirm}
        </Button>
        <Button size="lg" onClick={() => setAsked(false)}>
          {t.undo}
        </Button>
      </div>
    </div>
  );
}

function MissingList({
  view,
  context,
  controls,
  editing,
  onEdit,
}: {
  view: RollView;
  context: PersonContext;
  controls: RollCallControls;
  editing: string | null;
  onEdit: (id: string | null) => void;
}) {
  if (view.missing.length === 0) return null;
  return (
    <ul className="roll-missing" aria-label={context.t.missing}>
      {view.missing.map((person) => (
        <MissingRow
          key={person.id}
          person={person}
          context={context}
          editing={editing === person.id}
          held={controls.held.has(person.id)}
          sending={controls.sending.has(person.id)}
          onPresent={() => controls.hold(person.id)}
          onCancel={() => controls.cancel(person.id)}
          onEdit={() => onEdit(person.id)}
          onClose={() => onEdit(null)}
          onSaved={controls.refresh}
        />
      ))}
    </ul>
  );
}

export interface RollCallProps {
  initial: RollCallDto;
  branchId: string | null;
  timetable: Timetable | null;
  kind: OrganizationKind;
  /** The reader's own record, which somebody else has to write. */
  ownId: string | null;
  locale: Locale;
}

/** "Who is here?": one sentence, the missing people, then everybody else. */
function useRollCallState({ initial, branchId, timetable, kind, ownId, locale }: RollCallProps) {
  const t = rollCallCopy[locale];
  const controls = useRollCall(initial, branchId);
  const [group, setGroup] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const { roll, problem } = controls;
  const chips = chipsOf(roll.groups);
  const [query, setQuery] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const filtered = query.trim().length > 0;
  const [applying, setApplying] = useState(false);
  const locked = applying || editing !== null || controls.held.size > 0 || controls.sending.size > 0;
  const full = viewOf(roll, group, editing);
  const view = searchRoll(full, query);
  const names = new Map(roll.groups.map(({ id, name }) => [id, name]));
  const context: PersonContext = {
    t,
    date: roll.date,
    open: roll.open,
    ownId,
    detail: ({ groupId, number }) => [group ? null : names.get(groupId), number].filter(Boolean).join(' · '),
    time: (iso) => formatTime(iso, roll.timezone, locale),
  };
  const busy = (id: string) => id === ownId || controls.held.has(id) || controls.sending.has(id);
  const rest = presumedPresent(view.missing).filter(({ id }) => !busy(id) && id !== editing);
  const shown = [...view.missing, ...view.here, ...view.waiting, ...view.others];
  const people = [...new Map(shown.map((person) => [person.id, person])).values()];

  return {
    full,
    controls,
    kind,
    locale,
    t,
    chips,
    locked,
    roll,
    group,
    setGroup,
    setEditing,
    query,
    filtered,
    field,
    setQuery,
    people,
    problem,
    view,
    context,
    editing,
    rest,
    timetable,
    branchId,
    names,
    applying,
    setApplying,
  };
}

function RollFilters({
  chips,
  locked,
  roll,
  group,
  kind,
  locale,
  t,
  setGroup,
  setEditing,
  query,
  filtered,
  field,
  setQuery,
  people,
}: ReturnType<typeof useRollCallState>) {
  return (
    <>
      {chips.length > 1 ? (
        <fieldset disabled={locked} className="roll-selector">
          <GroupChips
            chips={chips}
            totals={roll.totals}
            selected={group}
            severalPlaces={new Set(roll.groups.map((item) => item.branchId)).size > 1}
            labels={placeLabels(kind, locale, t)}
            t={t}
            onSelect={(key) => {
              setGroup(key);
              setEditing(null);
            }}
          />
        </fieldset>
      ) : null}
      {roll.people.length > 0 || query ? (
        <div className={filtered ? 'roll-search' : 'roll-search roll-no-print'}>
          <label>
            {t.findPerson}
            <input
              type="search"
              ref={field}
              autoComplete="off"
              dir="auto"
              disabled={locked}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          {query && (
            <Button
              disabled={locked}
              onClick={() => {
                setQuery('');
                field.current?.focus();
              }}
            >
              {t.clearQuery}
            </Button>
          )}
          <span role="status">
            {filtered ? (people.length ? fill(t.matches, { n: people.length }) : t.noMatch) : null}
          </span>
        </div>
      ) : null}
    </>
  );
}

export function RollCall(props: Parameters<typeof useRollCallState>[0]) {
  const model = useRollCallState(props);
  const {
    full,
    controls,
    kind,
    locale,
    t,
    problem,
    view,
    context,
    editing,
    setEditing,
    roll,
    filtered,
    rest,
    timetable,
    branchId,
    group,
    names,
    applying,
    setApplying,
    people,
  } = model;
  return (
    <div className="roll">
      <Headline view={full} controls={controls} kind={kind} locale={locale} t={t} />
      <RollFilters {...model} />
      {problem ? (
        <p className="alert alert-danger" role="alert">
          {problem.kind === 'failed' ? t.failed : fill(t.closed, { n: problem.people })}
        </p>
      ) : null}
      <MissingList view={view} context={context} controls={controls} editing={editing} onEdit={setEditing} />
      {roll.people.length === 0 ? <p>{t.nobody}</p> : null}
      {roll.open && !filtered ? (
        <MarkRest
          people={rest}
          total={view.missing.length}
          controls={controls}
          kind={kind}
          locale={locale}
          t={t}
        />
      ) : null}
      <PeopleList expanded={filtered} title={t.here} people={view.here} context={context} />
      <PeopleList expanded={filtered} title={t.waiting} people={view.waiting} context={context} />
      <PeopleList expanded={filtered} title={t.others} people={view.others} context={context} />
      {!filtered && timetable && branchId ? (
        <TimetablePanel
          key={group ?? 'all'}
          groupName={group ? (names.get(group) ?? null) : null}
          pending={applying}
          setPending={setApplying}
          timetable={timetable}
          branchId={branchId}
          group={group}
          kind={kind}
          locale={locale}
          t={t}
          onApplied={controls.refresh}
        />
      ) : null}
      {!filtered && (
        <div className="roll-actions roll-no-print">
          <Button onClick={() => window.print()}>{t.print}</Button>
          <Button
            onClick={() => download(rollCallCsv(roll, people, kind, locale, t), `Nawba-${roll.date}.csv`)}
          >
            {t.export}
          </Button>
        </div>
      )}
    </div>
  );
}
