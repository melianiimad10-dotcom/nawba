import { NO_GROUP, type Timetable } from './model';
import { timetableTarget } from './timetable-target';

const timetable = (unplanned: Timetable['unplanned']): Timetable => ({ shifts: [], unplanned });

describe('timetableTarget', () => {
  const day = timetable([
    { groupId: 'g-1', people: 3 },
    { groupId: 'g-2', people: 0 },
    { groupId: null, people: 2 },
  ]);

  it('aims at one group with people', () => {
    expect(timetableTarget(day, 'g-1')).toEqual({ count: 3, assignment: { departmentId: 'g-1' } });
  });

  it('aims at the whole place only when chosen explicitly', () => {
    const target = timetableTarget(day, null);
    expect(target).toEqual({ count: 5, assignment: {} });
    expect(target.assignment).not.toHaveProperty('departmentId');
  });

  it('never widens people without a group to the whole place', () => {
    expect(timetableTarget(day, NO_GROUP)).toEqual({ count: 2, assignment: null });
  });

  it('gives nothing for a group with nobody', () => {
    expect(timetableTarget(day, 'g-2')).toEqual({ count: 0, assignment: null });
    expect(timetableTarget(day, 'unknown')).toEqual({ count: 0, assignment: null });
  });

  it('gives nothing for the whole place when nobody is unplanned', () => {
    expect(timetableTarget(timetable([]), null)).toEqual({ count: 0, assignment: null });
  });

  it('rejects an empty group', () => {
    expect(timetableTarget(day, '')).toEqual({ count: 0, assignment: null });
    expect(timetableTarget(day, '   ')).toEqual({ count: 0, assignment: null });
  });

  it('rejects an empty group even when people carry it', () => {
    const odd = timetable([{ groupId: '', people: 3 }]);
    expect(timetableTarget(odd, '')).toEqual({ count: 3, assignment: null });
  });

  it('gives nothing for people without a group when there are none', () => {
    expect(timetableTarget(timetable([{ groupId: 'g-1', people: 1 }]), NO_GROUP)).toEqual({
      count: 0,
      assignment: null,
    });
  });
});
