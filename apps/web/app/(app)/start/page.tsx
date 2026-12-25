import { redirect } from 'next/navigation';
import type { BadgeTone } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button-link';
import { PageHeader } from '@/components/ui/page-header';
import { Panel } from '@/components/ui/panel';
import { interpolate } from '@/lib/i18n/interpolate';
import { getI18n } from '@/lib/i18n/server';
import { canManageBranches } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { WORDS } from '@/lib/vocabulary';
import { startCopy, type StartCopy } from './copy';
import { KindForm } from './kind-form';
import { loadStart, type StartData } from './load';
import { Figures, Step, Ways } from './step';
import { nextStep, startSteps, type StepState } from './steps';
import './start.css';

const TONES: Record<StepState, BadgeTone> = {
  done: 'success',
  partial: 'warning',
  todo: 'neutral',
  unknown: 'danger',
};

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const main = (yes: boolean) => (yes ? 'primary' : 'secondary');

/** What cannot be a step of its own but decides who is « missing ». */
function Schedules({ t, count }: { t: StartCopy; count: StartData['schedules'] }) {
  return (
    <Panel className="start-step">
      <h2>{t.next}</h2>
      <p>{t.nextText}</p>
      <Figures t={t} items={[[t.schedules, count]]} />
      <div className="start-actions">
        <ButtonLink href="/shifts">{t.nextAction}</ButtonLink>
        <ButtonLink href="/dashboard">{t.dashboard}</ButtonLink>
      </div>
    </Panel>
  );
}

/** First visit of an administrator: four steps, checked against real data. */
export default async function StartPage() {
  const [user, token, { locale }] = await Promise.all([
    requireUser(),
    getSessionToken(),
    getI18n(),
  ]);
  if (!canManageBranches(user)) redirect('/dashboard');
  const t = startCopy[locale];
  const kind = user.organizationKind ?? 'company';
  const words = WORDS[kind][locale];
  const data = await loadStart(token, user.timezone);
  const steps = startSteps(data);
  const next = nextStep(steps);
  const badge = (state: StepState) => ({ state: t.states[state], tone: TONES[state] });
  return (
    <div className="stack start">
      <PageHeader title={t.title} description={t.intro} />
      {Object.values(steps).includes('unknown') ? (
        <p className="alert alert-danger" role="alert">
          {t.unread}
        </p>
      ) : null}
      <ol className="start-steps">
        <Step
          title={t.kindTitle}
          why={t.kindWhy}
          state={interpolate(t.states.current, { kind: words.kind })}
          tone="neutral"
        >
          <KindForm current={kind} locale={locale} />
        </Step>
        <Step title={t.placeTitle} why={t.placeWhy} {...badge(steps.place)}>
          <Figures t={t} items={[[capital(words.places), data.places]]} />
          <ButtonLink href="/branches" variant={main(next === 'place')}>
            {t.placeAction}
          </ButtonLink>
        </Step>
        <Step title={t.peopleTitle} why={t.peopleWhy} {...badge(steps.people)}>
          <Figures
            t={t}
            items={[
              [capital(words.groups), data.groups],
              [capital(words.people), data.people],
            ]}
          />
          <div className="start-actions">
            <ButtonLink href="/branches" variant={main(next === 'people' && !data.groups)}>
              {t.groupAction}
            </ButtonLink>
            <ButtonLink href="/employees" variant={main(next === 'people' && Boolean(data.groups))}>
              {t.peopleAction}
            </ButtonLink>
          </div>
        </Step>
        <Step title={t.arriveTitle} why={t.arriveWhy} {...badge(steps.arrive)}>
          {data.arrivals === null ? null : <p>{data.arrivals ? t.arrived : t.notArrived}</p>}
          <Ways t={t} data={data} main={next === 'arrive'} />
        </Step>
      </ol>
      <Schedules t={t} count={data.schedules} />
    </div>
  );
}
