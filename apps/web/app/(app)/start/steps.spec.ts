import { startCopy } from './copy';
import { nextStep, startSteps } from './steps';

describe('startSteps', () => {
  it('starts with everything to do', () => {
    const steps = startSteps({ places: 0, groups: 0, people: 0, arrivals: false });
    expect(steps).toEqual({ place: 'todo', people: 'todo', arrive: 'todo' });
    expect(nextStep(steps)).toBe('place');
  });

  it.each([
    [0, 11],
    [2, 0],
  ])('says started with %i groups and %i people', (groups, people) => {
    const steps = startSteps({ places: 1, groups, people, arrivals: false });
    expect(steps.people).toBe('partial');
    expect(nextStep(steps)).toBe('people');
  });

  it('is finished only when an arrival was recorded', () => {
    const facts = { places: 1, groups: 1, people: 100 };
    expect(nextStep(startSteps({ ...facts, arrivals: false }))).toBe('arrive');
    expect(nextStep(startSteps({ ...facts, arrivals: true }))).toBeNull();
  });

  it('never shows an unread figure as done or to do', () => {
    const steps = startSteps({ places: null, groups: 1, people: null, arrivals: null });
    expect(new Set(Object.values(steps))).toEqual(new Set(['unknown']));
  });

  it('keeps the marks in the three languages', () => {
    for (const copy of Object.values(startCopy)) {
      expect(copy.states.current).toContain('{kind}');
      expect(copy.count).toMatch(/\{label\}.*\{count\}/);
    }
  });
});
