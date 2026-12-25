export type StepState = 'done' | 'partial' | 'todo' | 'unknown';

/** What was read from the API. null: it could not be read. */
export interface StartFacts {
  places: number | null;
  groups: number | null;
  people: number | null;
  /** Someone checked in during the last seven days, in any way. */
  arrivals: boolean | null;
}

export interface StartSteps {
  place: StepState;
  people: StepState;
  arrive: StepState;
}

function peopleState({ groups, people }: StartFacts): StepState {
  if (groups === null || people === null) return 'unknown';
  if (groups > 0 && people > 0) return 'done';
  return groups > 0 || people > 0 ? 'partial' : 'todo';
}

const known = (value: boolean | null): StepState =>
  value === null ? 'unknown' : value ? 'done' : 'todo';

/** State of the steps that data can prove. The kind always has a value, so it has none. */
export function startSteps(facts: StartFacts): StartSteps {
  return {
    place: known(facts.places === null ? null : facts.places > 0),
    people: peopleState(facts),
    arrive: known(facts.arrivals),
  };
}

/** The first step still to do gets the main button. */
export function nextStep(steps: StartSteps): keyof StartSteps | null {
  const order = ['place', 'people', 'arrive'] as const;
  return order.find((key) => steps[key] === 'todo' || steps[key] === 'partial') ?? null;
}
