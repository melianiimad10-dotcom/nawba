/**
 * Hungarian algorithm: gives each row its own column at the lowest total cost.
 * Needs at least as many columns as rows. Returns the column of each row.
 */
export function assignLowestCost(cost: readonly (readonly number[])[]): number[] {
  const rows = cost.length;
  const columns = cost[0]?.length ?? 0;
  if (rows > columns) throw new Error('More rows than columns');
  const rowPotential = new Array<number>(rows + 1).fill(0);
  const columnPotential = new Array<number>(columns + 1).fill(0);
  /** Row holding each column, from 1. Zero is free. */
  const holder = new Array<number>(columns + 1).fill(0);
  function augment(row: number) {
    const slack = new Array<number>(columns + 1).fill(Infinity);
    const previous = new Array<number>(columns + 1).fill(0);
    const seen = new Array<boolean>(columns + 1).fill(false);
    holder[0] = row;
    let column = 0;
    do {
      seen[column] = true;
      const current = holder[column];
      let step = Infinity;
      let next = 0;
      for (let j = 1; j <= columns; j += 1) {
        if (seen[j]) continue;
        const value = cost[current - 1][j - 1] - rowPotential[current] - columnPotential[j];
        if (value < slack[j]) {
          slack[j] = value;
          previous[j] = column;
        }
        if (slack[j] < step) {
          step = slack[j];
          next = j;
        }
      }
      for (let j = 0; j <= columns; j += 1) {
        if (seen[j]) {
          rowPotential[holder[j]] += step;
          columnPotential[j] -= step;
        } else {
          slack[j] -= step;
        }
      }
      column = next;
    } while (holder[column] !== 0);
    while (column !== 0) {
      holder[column] = holder[previous[column]];
      column = previous[column];
    }
  }
  for (let row = 1; row <= rows; row += 1) {
    augment(row);
  }
  const result = new Array<number>(rows).fill(-1);
  for (let j = 1; j <= columns; j += 1) {
    if (holder[j] > 0) result[holder[j] - 1] = j - 1;
  }
  return result;
}
