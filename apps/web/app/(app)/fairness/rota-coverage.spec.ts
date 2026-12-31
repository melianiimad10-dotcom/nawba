import { planRota, type RotaRequest } from '@nawba/shared';
import { coversRequest } from './rota-coverage';
const request: RotaRequest = {
  branchId: 'branch',
  from: '2028-02-27',
  weeks: 2,
  needs: [{ shiftId: 'day', staff: 3 }],
};
const makePlan = () =>
  planRota({
    ...request,
    shifts: [{ id: 'day', startMinute: 480, endMinute: 960, workingDays: [0, 1, 2, 3, 4] }],
    employees: [{ id: 'p', points: 0, usualShiftId: null, previousShiftId: null, leaves: [] }],
  });
describe('coverage of a rota proposal', () => {
  it('accepts the planner output across a leap day with two vacant places', () => {
    const plan = makePlan();
    expect(plan.weeks[0]?.missing).toEqual([{ shiftId: 'day', staff: 2 }]);
    expect(coversRequest(plan, request)).toBe(true);
  });
  it('rejects incomplete, overlapping and shifted weeks', () => {
    const plan = makePlan();
    const second = plan.weeks[1]!;
    second.to = second.from;
    expect(coversRequest(plan, request)).toBe(false);
    plan.weeks[1] = plan.weeks[0]!;
    expect(coversRequest(plan, request)).toBe(false);
    plan.weeks.pop();
    expect(coversRequest(plan, request)).toBe(false);
  });
  it.each([0, 1, 1.5, 3, -1])('rejects incorrect missing count %s', (staff) => {
    const plan = makePlan();
    plan.weeks[1]!.missing = [{ shiftId: 'day', staff }];
    expect(coversRequest(plan, request)).toBe(false);
  });
  it('rejects split vacancy rows, which the table would only display once', () => {
    const plan = makePlan();
    plan.weeks[0]!.missing = Array(2).fill({ shiftId: 'day', staff: 1 });
    expect(coversRequest(plan, request)).toBe(false);
  });
  it('rejects assignments and vacancies on unrequested shifts', () => {
    const plan = makePlan();
    plan.weeks[0]!.assignments[0]!.shiftId = 'night';
    expect(coversRequest(plan, request)).toBe(false);
    const other = makePlan();
    other.weeks[0]!.missing.push({ shiftId: 'night', staff: 1 });
    expect(coversRequest(other, request)).toBe(false);
  });
});
