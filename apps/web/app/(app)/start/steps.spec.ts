import type { OrganizationSetup } from '@nawba/shared';
import { startCopy } from './copy';
import { nextStep, startSteps } from './steps';

const EMPTY: OrganizationSetup = {
  places: 0,
  groups: 0,
  people: 0,
  scheduled: 0,
  shifts: 0,
  arrived: false,
};
const READY = { places: 1, groups: 1, people: 100, scheduled: 90, shifts: 2, arrived: true };

describe('startSteps', () => {
  it('starts with everything to do', () => {
    const steps = startSteps(EMPTY);
    expect(new Set(Object.values(steps))).toEqual(new Set(['todo']));
    expect(nextStep(steps)).toBe('place');
  });

  it.each([
    ['place', { places: 0 }, 'todo'],
    ['people', { groups: 0 }, 'partial'],
    ['people', { people: 0 }, 'partial'],
    ['schedule', { scheduled: 0 }, 'partial'],
    ['schedule', { scheduled: 0, shifts: 0 }, 'todo'],
    ['arrive', { arrived: false }, 'todo'],
  ] as const)('stops at %s with %j', (step, missing, state) => {
    const steps = startSteps({ ...READY, ...missing });
    expect([nextStep(steps), steps[step]]).toEqual([step, state]);
  });

  it('is finished only when everything is there', () => {
    expect(nextStep(startSteps(READY))).toBeNull();
  });

  it('never shows an unread figure as done or to do', () => {
    const steps = startSteps(null);
    expect(new Set(Object.values(steps))).toEqual(new Set(['unknown']));
    expect(nextStep(steps)).toBeNull();
  });

  it('keeps the marks in the three languages', () => {
    for (const copy of Object.values(startCopy)) {
      expect(copy.states.current).toContain('{kind}');
      expect(copy.count).toMatch(/\{label\}.*\{count\}/);
    }
  });
});
