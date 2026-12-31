import type { Flow, FlowKey } from './simulator-flow';

export interface Box {
  key: FlowKey;
  amount: number;
  x: number;
  y: number;
  height: number;
  last: boolean;
}
export interface Band {
  key: FlowKey;
  from: FlowKey;
  amount: number;
  thickness: number;
  path: string;
}
export interface FlowLayout {
  boxes: Box[];
  bands: Band[];
  /** Pixels per centime, the same for every band. */
  scale: number;
}

export interface Frame {
  /** Width of the diagram without its labels. */
  width: number;
  height: number;
  gap: number;
  node: number;
}

interface Point {
  x: number;
  y: number;
  /** A passing band runs straight along a column. */
  straight: number;
}

/** Closed outline of a band of constant thickness through its points. */
function outline(points: Point[], thickness: number): string {
  const edge = (list: { x: number; y: number }[]) =>
    list
      .slice(1)
      .map(({ x, y }, index) => {
        const from = list[index];
        const middle = ((from.x + x) / 2).toFixed(1);
        return from.y === y
          ? `L${x.toFixed(1)} ${y.toFixed(2)}`
          : `C${middle} ${from.y.toFixed(2)} ${middle} ${y.toFixed(2)} ${x.toFixed(1)} ${y.toFixed(2)}`;
      })
      .join('');
  const top = points.flatMap(({ x, y, straight }) =>
    straight ? [{ x, y }, { x: x + straight, y }] : [{ x, y }],
  );
  const bottom = top.map(({ x, y }) => ({ x, y: y + thickness })).reverse();
  return `M${top[0].x.toFixed(1)} ${top[0].y.toFixed(2)}${edge(top)}V${bottom[0].y.toFixed(2)}${edge(bottom)}Z`;
}

/** Places nodes and bands. Every height is the amount at one common scale. */
export function layoutFlow(flow: Flow, { width, height, gap, node }: Frame): FlowLayout {
  const { columns, links, total } = flow;
  const tallest = Math.max(...columns.map((column) => column.length));
  const scale = (height - gap * (tallest - 1)) / total;
  const step = (width - node) / (columns.length - 1);
  const placed = columns.map((column, index) => {
    const used = total * scale + gap * (column.length - 1);
    let y = (height - used) / 2;
    return column.map((entry) => {
      const box = { ...entry, x: index * step, y, height: entry.amount * scale };
      y += box.height + gap;
      return box;
    });
  });
  const boxes = placed.flatMap((column, index) =>
    column
      .filter(({ through }) => !through)
      .map(({ key, amount, x, y, height: size }): Box => ({
        key, amount, x, y, height: size, last: index === columns.length - 1,
      })),
  );
  const find = (key: FlowKey) => boxes.find((box) => box.key === key);
  const leaving = new Map<FlowKey, number>();
  const arriving = new Map<FlowKey, number>();
  const bands = links.flatMap((link): Band[] => {
    const [source, target] = [find(link.from), find(link.key)];
    if (!source || !target) return [];
    const thickness = link.amount * scale;
    const out = leaving.get(link.from) ?? 0;
    const into = arriving.get(link.key) ?? 0;
    leaving.set(link.from, out + thickness);
    arriving.set(link.key, into + thickness);
    const passing = placed
      .flat()
      .filter((box) => box.through && box.key === link.key && box.x > source.x)
      .map(({ x, y }): Point => ({ x, y, straight: node }));
    const points = [
      { x: source.x + node, y: source.y + out, straight: 0 },
      ...passing,
      { x: target.x, y: target.y + into, straight: 0 },
    ];
    return [{ ...link, thickness, path: outline(points, thickness) }];
  });
  return { boxes, bands, scale };
}

/** Spreads label centres so that none overlaps, as close to their marks as possible. */
export function spreadLabels(centres: number[], spacing: number, height: number): number[] {
  const placed: number[] = [];
  for (const centre of centres)
    placed.push(Math.max(centre, spacing / 2, (placed.at(-1) ?? -Infinity) + spacing));
  let limit = height - spacing / 2;
  for (let index = placed.length - 1; index >= 0; index -= 1) {
    placed[index] = Math.min(placed[index], limit);
    limit = placed[index] - spacing;
  }
  return placed;
}
