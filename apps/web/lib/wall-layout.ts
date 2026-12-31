/** Size of a plate and distance between two plates, in scene units. */
export const PLATE = { width: 1, depth: 0.46, thickness: 0.05 };
const PITCH = { x: 1.14, z: 0.68 };
const PADDING = 0.16;
/** Free band at the back of a block, for the name of the group. */
export const HEADER = 0.9;
const GAP = 0.55;
const MIN_WIDTH = 2.4;
/** Shapes tried for the blocks, from nearly square to a single long row. */
const BLOCK_RATIOS = [1.4, 1.9, 2.6, 3.6, 5, 7, 10];
const WIDTHS_TRIED = 40;
/** Height of the camera above the floor, as an angle. */
export const TILT = 0.98;

export interface Point {
  x: number;
  z: number;
}

export interface WallBlock extends Point {
  width: number;
  depth: number;
  /** Centre of each plate, in the order of the people. */
  plates: Point[];
}

export interface WallLayout {
  width: number;
  depth: number;
  blocks: WallBlock[];
}

function sizeBlock(count: number, ratio: number) {
  const columns = Math.max(1, Math.ceil(Math.sqrt((count * ratio * PITCH.z) / PITCH.x)));
  const rows = Math.ceil(count / columns);
  return {
    count,
    columns,
    width: Math.max(MIN_WIDTH, columns * PITCH.x + PADDING * 2),
    depth: HEADER + rows * PITCH.z + PADDING,
  };
}

type Size = ReturnType<typeof sizeBlock>;
interface Shelf {
  sizes: Size[];
  width: number;
  depth: number;
}

/** Fill rows in the given order, none wider than the limit. */
function shelve(sizes: Size[], limit: number): Shelf[] {
  const shelves: Shelf[] = [];
  for (const size of sizes) {
    const last = shelves[shelves.length - 1];
    if (last && last.width + GAP + size.width <= limit + 1e-6) {
      last.sizes.push(size);
      last.width += GAP + size.width;
      last.depth = Math.max(last.depth, size.depth);
    } else {
      shelves.push({ sizes: [size], width: size.width, depth: size.depth });
    }
  }
  return shelves;
}

const extent = (shelves: Shelf[]) => ({
  width: Math.max(...shelves.map(({ width }) => width)),
  depth: shelves.reduce((sum, { depth }) => sum + depth, GAP * (shelves.length - 1)),
});

/** The arrangement that appears largest on a screen of this shape. */
function bestShelves(counts: number[], aspect: number): Shelf[] {
  let best: Shelf[] = [];
  let bestCost = Infinity;
  for (const ratio of BLOCK_RATIOS) {
    const sizes = counts.map((count) => sizeBlock(count, ratio));
    const narrowest = Math.max(...sizes.map(({ width }) => width));
    const widest = sizes.reduce((sum, { width }) => sum + width + GAP, 0);
    for (let step = 0; step <= WIDTHS_TRIED; step += 1) {
      const shelves = shelve(sizes, narrowest + ((widest - narrowest) * step) / WIDTHS_TRIED);
      const { width, depth } = extent(shelves);
      const cost = Math.max(width / aspect, depth * Math.sin(TILT));
      if (cost < bestCost - 1e-6) [best, bestCost] = [shelves, cost];
    }
  }
  return best;
}

function placePlates({ count, columns }: Size, x: number, back: number, side: number): Point[] {
  return Array.from({ length: count }, (_, index) => ({
    x: x + side * ((index % columns) - (columns - 1) / 2) * PITCH.x,
    z: back + HEADER + (Math.floor(index / columns) + 0.5) * PITCH.z,
  }));
}

/**
 * One block per group around the origin, in reading order. The same counts
 * always give the same places. Right to left, the first block is on the right.
 */
export function layoutWall(counts: number[], aspect: number, rtl = false): WallLayout {
  if (counts.length === 0) return { width: 0, depth: 0, blocks: [] };
  const side = rtl ? -1 : 1;
  const shelves = bestShelves(counts, aspect);
  const { width, depth } = extent(shelves);
  const blocks: WallBlock[] = [];
  let back = -depth / 2;
  for (const shelf of shelves) {
    let start = -shelf.width / 2;
    for (const size of shelf.sizes) {
      const x = side * (start + size.width / 2);
      blocks.push({
        x,
        z: back + size.depth / 2,
        width: size.width,
        depth: size.depth,
        plates: placePlates(size, x, back, side),
      });
      start += size.width + GAP;
    }
    back += shelf.depth + GAP;
  }
  return { width, depth, blocks };
}

/** Distance from which a rectangle of the floor fits entirely in the view. */
export function fitDistance(width: number, depth: number, fovDegrees: number, aspect: number) {
  const half = Math.tan((fovDegrees * Math.PI) / 360);
  return Math.max(
    ...[-depth / 2, depth / 2].map((z) => {
      const nearer = z * Math.cos(TILT);
      const height = Math.abs(z * Math.sin(TILT));
      return nearer + Math.max(width / 2 / (half * aspect), height / half);
    }),
  );
}

/** Cells of the shared label image: fewer pixels each when there are many people. */
export function atlasGrid(count: number) {
  const cellWidth = count <= 160 ? 320 : 192;
  const cellHeight = Math.round(cellWidth * PLATE.depth);
  const columns = Math.min(Math.max(1, count), Math.floor(4096 / cellWidth));
  const rows = Math.max(1, Math.ceil(count / columns));
  return { cellWidth, cellHeight, columns, rows };
}

/** Largest size at which a text fits; below the smallest one it is cut. */
export function fitText(
  text: string,
  room: number,
  sizes: { largest: number; smallest: number },
  measure: (text: string, size: number) => number,
): { text: string; size: number } {
  for (let size = sizes.largest; size > sizes.smallest; size -= 2) {
    if (measure(text, size) <= room) return { text, size };
  }
  const size = sizes.smallest;
  if (measure(text, size) <= room) return { text, size };
  const letters = Array.from(text);
  while (letters.length > 1 && measure(`${letters.join('').trimEnd()}…`, size) > room) letters.pop();
  return { text: `${letters.join('').trimEnd()}…`, size };
}
