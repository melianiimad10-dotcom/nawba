import type { OrganizationSetup } from '@nawba/shared';

export type StepState = 'done' | 'partial' | 'todo' | 'unknown';

const ORDER = ['place', 'people', 'schedule', 'arrive'] as const;
export type StepKey = (typeof ORDER)[number];
export type StartSteps = Record<StepKey, StepState>;

/** Two things make the step: none is « to do », one is « started ». */
const pair = (first: boolean, second: boolean): StepState =>
  first && second ? 'done' : first || second ? 'partial' : 'todo';

/**
 * State of the steps that data can prove. null: it could not be read. The kind
 * of establishment always has a value, so it has no state.
 */
export function startSteps(setup: OrganizationSetup | null): StartSteps {
  if (!setup) return { place: 'unknown', people: 'unknown', schedule: 'unknown', arrive: 'unknown' };
  const { places, groups, people, shifts, scheduled, arrived } = setup;
  return {
    place: places > 0 ? 'done' : 'todo',
    people: pair(groups > 0, people > 0),
    schedule: pair(shifts > 0, scheduled > 0),
    arrive: arrived ? 'done' : 'todo',
  };
}

/** The first step still to do gets the main button. */
export function nextStep(steps: StartSteps): StepKey | null {
  return ORDER.find((key) => steps[key] === 'todo' || steps[key] === 'partial') ?? null;
}
