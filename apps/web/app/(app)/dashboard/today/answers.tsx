import type { AuthenticatedUser } from '@nawba/shared';
import type { ReactNode } from 'react';
import { ButtonLink } from '@/components/ui/button-link';
import { Panel } from '@/components/ui/panel';
import { formatTime } from '@/lib/format';
import { interpolate } from '@/lib/i18n/interpolate';
import type { Locale, Messages } from '@/lib/i18n/types';
import { canManageAttendance, canManageShifts } from '@/lib/roles';
import { todayCopy } from './copy';
import { sumApprovals, type ApprovalCounts, type TodayFacts, type TodayPerson } from './model';
import { decisionSentence, othersSentence, peopleSentence, type Phase } from './words';
import './today.css';

const SHOWN_NAMES = 6;

interface AnswersProps {
  facts: TodayFacts;
  approvals: ApprovalCounts | null;
  phase: Phase;
  date: string;
  user: AuthenticatedUser;
  locale: Locale;
  messages: Messages;
}

function Names({
  people,
  user,
  locale,
}: {
  people: TodayPerson[];
  user: AuthenticatedUser;
  locale: Locale;
}) {
  const rest = people.length - SHOWN_NAMES;
  return (
    <ul className="today-names">
      {people.slice(0, SHOWN_NAMES).map(({ id, name, arrivedAt }) => (
        <li key={id}>
          <bdi>{name}</bdi>
          {arrivedAt ? <time dateTime={arrivedAt}>{formatTime(arrivedAt, user.timezone, locale)}</time> : null}
        </li>
      ))}
      {rest > 0 ? <li className="today-more">{othersSentence(rest, locale)}</li> : null}
    </ul>
  );
}

function Answer({
  question,
  count,
  sentence,
  none,
  tone,
  children,
}: {
  question: string;
  count: number;
  sentence: string;
  none: string;
  tone?: 'danger' | 'warning';
  children?: ReactNode;
}) {
  return (
    <Panel className="today-answer">
      <h2>{question}</h2>
      {count > 0 ? (
        <p className="today-count" data-tone={tone}>
          <strong>{count}</strong> <span>{sentence}</span>
        </p>
      ) : (
        <p className="today-none">{none}</p>
      )}
      {children}
    </Panel>
  );
}

function HereAnswer({ facts, phase, user, locale }: AnswersProps) {
  const t = todayCopy[locale];
  const words = { phase, kind: user.organizationKind ?? 'company', locale };
  const notes = [
    { label: t.expected, value: facts.expected },
    { label: t.out, value: facts.out },
    { label: t.waiting, value: facts.waiting },
  ].filter(({ value }) => value > 0);
  return (
    <Panel className="today-here">
      <h2>{t.questions[phase].here}</h2>
      <p className="today-big" aria-live="polite" aria-atomic="true">
        <strong>{facts.here}</strong> <span>{peopleSentence('here', facts.here, words)}</span>
      </p>
      <dl>
        {notes.map(({ label, value }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

function DecisionsAnswer({
  approvals,
  locale,
  messages,
}: {
  approvals: ApprovalCounts;
  locale: Locale;
  messages: Messages;
}) {
  const t = todayCopy[locale];
  const { total, partial } = sumApprovals(approvals);
  const parts = (['corrections', 'leave', 'overtime'] as const).filter((key) => approvals[key]);
  return (
    <Answer
      question={t.decide}
      count={total}
      sentence={decisionSentence(total, locale)}
      none={partial ? t.decisionsUnread : t.noDecision}
    >
      {total > 0 ? (
        <>
          <ul className="today-names">
            {parts.map((key) => (
              <li key={key}>
                <span>{messages.requests[key]}</span>
                <strong>{approvals[key]}</strong>
              </li>
            ))}
          </ul>
          {partial ? <p>{t.decisionsUnread}</p> : null}
        </>
      ) : null}
      <ButtonLink href="/requests">{t.requests}</ButtonLink>
    </Answer>
  );
}

/** Who is here, who is missing, who is late, and what waits for a decision. */
export function TodayAnswers(props: AnswersProps) {
  const { facts, approvals, phase, date, user, locale, messages } = props;
  const t = todayCopy[locale];
  const words = { phase, kind: user.organizationKind ?? 'company', locale };
  const nobody = facts.expected === 0;
  return (
    <div className="today">
      <HereAnswer {...props} />
      <Answer
        question={t.questions[phase].missing}
        count={facts.missing.length}
        sentence={peopleSentence('missing', facts.missing.length, words)}
        none={nobody ? t.noneExpected : t.noneMissing[phase]}
        tone="danger"
      >
        <Names people={facts.missing} user={user} locale={locale} />
        {nobody && canManageShifts(user) ? (
          <ButtonLink href="/shifts">{t.schedules}</ButtonLink>
        ) : null}
        {!nobody && canManageAttendance(user) ? (
          <ButtonLink
            href={phase === 'today' ? '/roll-call' : `/roll-call?date=${date}`}
            variant={phase === 'today' && facts.missing.length > 0 ? 'primary' : 'secondary'}
          >
            {phase === 'today' ? t.rollCall : t.seeRollCall}
          </ButtonLink>
        ) : null}
      </Answer>
      <Answer
        question={t.questions[phase].late}
        count={facts.late.length}
        sentence={peopleSentence('late', facts.late.length, words)}
        none={t.noneLate[phase]}
        tone="warning"
      >
        <Names people={facts.late} user={user} locale={locale} />
        {facts.late.length > 0 ? <ButtonLink href="#attendance-log">{t.log}</ButtonLink> : null}
      </Answer>
      {approvals ? (
        <DecisionsAnswer approvals={approvals} locale={locale} messages={messages} />
      ) : null}
    </div>
  );
}

/** When the answers were read. Outside the live region: it changes every minute. */
export function ReadAt({ at, timezone, locale }: { at: string; timezone: string; locale: Locale }) {
  return <>{interpolate(todayCopy[locale].readAt, { time: formatTime(at, timezone, locale) })}</>;
}
