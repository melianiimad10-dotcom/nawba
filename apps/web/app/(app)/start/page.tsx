import { redirect } from 'next/navigation';
import type { BadgeTone } from '@/components/ui/badge';
import { ButtonLink } from '@/components/ui/button-link';
import { PageHeader } from '@/components/ui/page-header';
import { interpolate } from '@/lib/i18n/interpolate';
import { getI18n } from '@/lib/i18n/server';
import { canManageBranches } from '@/lib/roles';
import { getSessionToken, requireUser } from '@/lib/session';
import { WORDS } from '@/lib/vocabulary';
import { BranchCreateForm } from '../branches/branch-edit-form';
import { startCopy } from './copy';
import { KindForm } from './kind-form';
import { loadSetup, loadWays } from './load';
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

/** First visit of an administrator: five steps, checked against real data. */
async function loadStartPage() {
  const [user, token, { locale }] = await Promise.all([requireUser(), getSessionToken(), getI18n()]);
  if (!canManageBranches(user)) redirect('/dashboard');
  const t = startCopy[locale];
  const kind = user.organizationKind ?? 'company';
  const words = WORDS[kind][locale];
  const [setup, ways] = await Promise.all([loadSetup(token), loadWays(token)]);
  const steps = startSteps(setup);
  const next = nextStep(steps);
  const badge = (state: StepState) => ({ state: t.states[state], tone: TONES[state] });
  return { user, locale, t, kind, words, setup, ways, steps, next, badge };
}

export default async function StartPage() {
  const { user, locale, t, kind, words, setup, ways, steps, next, badge } = await loadStartPage();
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
          <Figures t={t} items={[[capital(words.places), setup?.places ?? null]]} />
          <div className="start-actions">
            <BranchCreateForm organizationId={user.organizationId} main={next === 'place'} />
            {setup?.places ? <ButtonLink href="/branches">{t.placeAction}</ButtonLink> : null}
          </div>
        </Step>
        <Step title={t.peopleTitle} why={t.peopleWhy} {...badge(steps.people)}>
          <Figures
            t={t}
            items={[
              [capital(words.groups), setup?.groups ?? null],
              [capital(words.people), setup?.people ?? null],
            ]}
          />
          <div className="start-actions">
            <ButtonLink href="/branches" variant={main(next === 'people' && !setup?.groups)}>
              {t.groupAction}
            </ButtonLink>
            <ButtonLink href="/employees" variant={main(next === 'people' && Boolean(setup?.groups))}>
              {t.peopleAction}
            </ButtonLink>
          </div>
        </Step>
        <Step title={t.scheduleTitle} why={t.scheduleWhy} {...badge(steps.schedule)}>
          <Figures
            t={t}
            items={[
              [t.schedules, setup?.shifts ?? null],
              [t.scheduled, setup && `${setup.scheduled} / ${setup.people}`],
            ]}
          />
          <ButtonLink href="/shifts" variant={main(next === 'schedule')}>
            {t.scheduleAction}
          </ButtonLink>
        </Step>
        <Step title={t.arriveTitle} why={t.arriveWhy} {...badge(steps.arrive)}>
          {setup ? <p>{setup.arrived ? t.arrived : t.notArrived}</p> : null}
          <Ways t={t} data={ways} main={next === 'arrive'} />
        </Step>
      </ol>
      {setup && next === null ? (
        <p className="alert alert-success start-finished" role="status">
          {t.finished}
        </p>
      ) : null}
      <div className="start-actions">
        <ButtonLink href="/dashboard" variant={main(next === null)}>
          {t.dashboard}
        </ButtonLink>
      </div>
    </div>
  );
}
