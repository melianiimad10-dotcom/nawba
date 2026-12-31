import { buildFlow, deductionRate, simulate, splitExactly, taxSlices, type Flow, type FlowMode } from './simulator-flow';
import { layoutFlow, spreadLabels } from './simulator-layout';

const MONTH = '2026-12';
/** Around every threshold, plus amounts with odd centimes. */
const SALARIES = [
  2_400_000, 3_296_700, 3_296_703, 3_846_153, 4_395_604, 5_000_000, 8_791_209, 12_345_677, 17_582_417, 20_000_000,
];
const MODES: FlowMode[] = ['employee', 'employer'];
const cases = SALARIES.flatMap((gross) => MODES.map((mode) => [gross, mode] as const));
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

function balance(flow: Flow) {
  const nodes = flow.columns.flat().filter(({ through }) => !through);
  return nodes.map(({ key, amount }) => ({
    key,
    amount,
    into: sum(flow.links.filter((link) => link.key === key).map((link) => link.amount)),
    out: sum(flow.links.filter((link) => link.from === key).map((link) => link.amount)),
  }));
}

describe('buildFlow', () => {
  it.each(cases)('reconciles %i centimes to the centime (%s)', (gross, mode) => {
    const flow = buildFlow(simulate(gross, MONTH), mode);
    const [first] = flow.columns[0];
    const ends = flow.columns.at(-1) ?? [];
    expect(sum(ends.map(({ amount }) => amount))).toBe(flow.total);
    for (const column of flow.columns)
      expect(sum(column.map(({ amount }) => amount))).toBe(flow.total);
    for (const { key, amount, into, out } of balance(flow)) {
      if (key !== first.key) expect({ key, into }).toEqual({ key, into: amount });
      if (!ends.some((end) => end.key === key)) expect({ key, out }).toEqual({ key, out: amount });
    }
    expect(flow.links.every(({ amount }) => Number.isInteger(amount) && amount > 0)).toBe(true);
  });

  it('uses the amounts of the payroll engine', () => {
    const { pay } = simulate(5_000_000, MONTH);
    expect(pay).toMatchObject({ cnas: 450_000, taxable: 4_550_000, employerContribution: 1_250_000, socialWorks: 25_000 });
    expect(buildFlow(simulate(5_000_000, MONTH), 'employer').total).toBe(6_275_000);
  });

  it('withholds nothing under the exemption and shares the tax above it', () => {
    expect(sum(taxSlices(simulate(2_400_000, MONTH)).map(({ tax }) => tax))).toBe(0);
    const simulation = simulate(12_345_677, MONTH);
    const slices = taxSlices(simulation);
    expect(slices[0]).toMatchObject({ amount: 2_000_000, tax: 0 });
    expect(sum(slices.map(({ tax }) => tax))).toBe(simulation.pay.irg);
    expect(sum(slices.map(({ amount }) => amount))).toBe(simulation.pay.taxable);
  });

  it('compares the net with the whole that is shown', () => {
    const simulation = simulate(2_400_000, MONTH);
    expect(deductionRate(simulation, 'employee')).toBeCloseTo(0.09, 10);
    expect(deductionRate(simulation, 'employer')).toBeCloseTo(1 - 0.91 / 1.255, 10);
  });
});

describe('splitExactly', () => {
  it('keeps the total whatever the weights', () => {
    expect(splitExactly(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(splitExactly(7, [0, 0])).toEqual([0, 0]);
    expect(sum(splitExactly(1_000_003, [0.1, 7, 13.37, 2]))).toBe(1_000_003);
  });
});

describe('layoutFlow', () => {
  const frame = { width: 700, height: 320, gap: 10, node: 8 };

  it.each(cases)('draws %i with widths proportional to amounts (%s)', (gross, mode) => {
    const { boxes, bands, scale } = layoutFlow(buildFlow(simulate(gross, MONTH), mode), frame);
    for (const { thickness, amount } of bands) expect(thickness).toBeCloseTo(amount * scale, 9);
    for (const { x, y, height } of boxes) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x + frame.node).toBeLessThanOrEqual(frame.width + 1e-9);
      expect(y).toBeGreaterThanOrEqual(-1e-9);
      expect(y + height).toBeLessThanOrEqual(frame.height + 1e-9);
    }
  });

  it('separates labels and keeps them inside', () => {
    const placed = spreadLabels([10, 12, 200, 310, 318], 40, 320);
    placed.slice(1).forEach((y, index) => expect(y - placed[index]).toBeGreaterThanOrEqual(40));
    expect(placed[0]).toBeGreaterThanOrEqual(20);
    expect(placed.at(-1)).toBeLessThanOrEqual(300);
  });
});
