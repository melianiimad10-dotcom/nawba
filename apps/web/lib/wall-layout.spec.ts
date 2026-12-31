import { atlasGrid, fitDistance, fitText, layoutWall, PLATE, TILT, type WallLayout } from './wall-layout';

const overlaps = (a: number[], b: number[]) =>
  a[0]! < b[1]! - 1e-6 && b[0]! < a[1]! - 1e-6 && a[2]! < b[3]! - 1e-6 && b[2]! < a[3]! - 1e-6;
const box = (x: number, z: number, width: number, depth: number) =>
  [x - width / 2, x + width / 2, z - depth / 2, z + depth / 2];

function expectClean({ blocks, width, depth }: WallLayout) {
  const boxes = blocks.map((b) => box(b.x, b.z, b.width, b.depth));
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect(overlaps(a, b)).toBe(false)));
  blocks.forEach(({ plates }, index) => {
    const [left, right, back, front] = boxes[index]!;
    const spots = plates.map(({ x, z }) => box(x, z, PLATE.width, PLATE.depth));
    for (const s of spots) {
      expect(s[0]).toBeGreaterThanOrEqual(left!);
      expect(s[1]).toBeLessThanOrEqual(right!);
      expect(s[2]).toBeGreaterThanOrEqual(back!);
      expect(s[3]).toBeLessThanOrEqual(front!);
    }
    expect(new Set(plates.map(({ x, z }) => `${x.toFixed(3)} ${z.toFixed(3)}`)).size).toBe(plates.length);
  });
  for (const [left, right, back, front] of boxes) {
    expect(Math.max(-left!, right!)).toBeLessThanOrEqual(width / 2 + 1e-6);
    expect(Math.max(-back!, front!)).toBeLessThanOrEqual(depth / 2 + 1e-6);
  }
}

describe('layoutWall', () => {
  it.each([[[1]], [[500]], [[32, 28, 30]], [[1, 1, 200, 3]], [Array.from({ length: 50 }, () => 10)]])(
    'places everybody once without overlap: %j',
    (counts) => {
      const layout = layoutWall(counts, 1.6);
      expect(layout.blocks.map(({ plates }) => plates.length)).toEqual(counts);
      expectClean(layout);
    },
  );

  it('handles no group, and mirrors from right to left', () => {
    expect(layoutWall([], 1.6)).toEqual({ width: 0, depth: 0, blocks: [] });
    const [ltr, rtl] = [layoutWall([5, 9], 4), layoutWall([5, 9], 4, true)];
    expectClean(rtl);
    expect(rtl.blocks[0]!.x).toBeCloseTo(-ltr.blocks[0]!.x);
    expect(rtl.blocks[0]!.plates[0]!.x).toBeCloseTo(-ltr.blocks[0]!.plates[0]!.x);
  });

  it('uses the shape of the screen', () => {
    const counts = Array.from({ length: 12 }, () => 30);
    const wide = layoutWall(counts, 3);
    const tall = layoutWall(counts, 0.8);
    expect(wide.width / wide.depth).toBeGreaterThan(tall.width / tall.depth);
  });
});

describe('fitDistance', () => {
  it('keeps the four corners in the view', () => {
    for (const [width, depth, aspect] of [[30, 14, 1.6], [4, 20, 1.6], [20, 4, 0.6]] as const) {
      const distance = fitDistance(width, depth, 30, aspect);
      const half = Math.tan(Math.PI / 12);
      for (const z of [-depth / 2, depth / 2]) {
        const away = distance - z * Math.cos(TILT);
        expect(width / 2 / away / half / aspect).toBeLessThanOrEqual(1 + 1e-9);
        expect(Math.abs(z * Math.sin(TILT)) / away / half).toBeLessThanOrEqual(1 + 1e-9);
      }
    }
  });
});

describe('atlasGrid', () => {
  it.each([0, 1, 32, 160, 161, 500, 600])('holds %d labels in a texture every computer accepts', (count) => {
    const { cellWidth, cellHeight, columns, rows } = atlasGrid(count);
    expect(columns * rows).toBeGreaterThanOrEqual(count);
    expect(columns * cellWidth).toBeLessThanOrEqual(4096);
    expect(rows * cellHeight).toBeLessThanOrEqual(4096);
  });
});

describe('fitText', () => {
  const measure = (text: string, size: number) => Array.from(text).length * size * 0.5;
  const sizes = { largest: 40, smallest: 20 };
  it('keeps short names large, shrinks longer ones and cuts the longest', () => {
    expect(fitText('Ali', 300, sizes, measure)).toEqual({ text: 'Ali', size: 40 });
    expect(fitText('Abderrahmane Belkacem', 300, sizes, measure)).toEqual({ text: 'Abderrahmane Belkacem', size: 28 });
    const long = fitText('عبد الرحمن بن عبد القادر بن محمد الصالح العربي', 300, sizes, measure);
    expect(long.size).toBe(20);
    expect(long.text.endsWith('…')).toBe(true);
    expect(measure(long.text, 20)).toBeLessThanOrEqual(300);
  });
});
