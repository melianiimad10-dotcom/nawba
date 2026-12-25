import type { Prisma } from '@prisma/client';
import type { MyDataPerson } from '@nawba/shared';

export type Db = Prisma.TransactionClient;

/** Whose copy is made. Every query below is limited to these identifiers. */
export interface Owner {
  userId: string;
  organizationId: string;
  employeeId: string;
  sessionId?: string;
}

/** Rows read at once, so that memory grows with the answer only. */
const BATCH = 500;
/** Four punches on each of 250 working days, during twenty-five years. */
export const MAX_ROWS = 25_000;

export interface Batch {
  take: number;
  skip?: number;
  cursor?: { id: string };
}

export interface PartRows<Item> {
  total: number;
  items: Item[];
}

/**
 * Reads a table in batches, newest first. `total` always tells how many rows
 * exist, so a cut can be written in the file.
 */
export async function readRows<Row extends { id: string }, Item>(
  count: () => Promise<number>,
  page: (batch: Batch) => Promise<Row[]>,
  convert: (rows: Row[]) => Item[] | Promise<Item[]>,
  limit = MAX_ROWS,
): Promise<PartRows<Item>> {
  const total = await count();
  const items: Item[] = [];
  let last: string | undefined;
  while (items.length < Math.min(total, limit)) {
    const take = Math.min(BATCH, limit - items.length);
    const rows = await page({ take, ...(last ? { skip: 1, cursor: { id: last } } : {}) });
    if (rows.length === 0) break;
    items.push(...(await convert(rows)));
    last = rows[rows.length - 1].id;
  }
  return { total, items };
}

/** A calendar day, stored as UTC midnight. */
export function day(date: Date | null): string | null {
  return date?.toISOString().slice(0, 10) ?? null;
}

export function iso(date: Date | null): string | null {
  return date?.toISOString() ?? null;
}

/** Describes people by the roles they hold today. Names are never read. */
export class People {
  private readonly roles = new Map<string, string>();

  constructor(
    private readonly db: Db,
    private readonly me: string,
  ) {}

  /** Loads the roles of the given accounts, then returns the describer. */
  async load(
    ids: (string | null)[],
  ): Promise<(id: string | null) => MyDataPerson> {
    const wanted = [...new Set(ids)].filter(
      (id): id is string => id !== null && id !== this.me && !this.roles.has(id),
    );
    if (wanted.length > 0) {
      const users = await this.db.user.findMany({
        where: { id: { in: wanted } },
        select: { id: true, userRoles: { select: { role: { select: { name: true } } } } },
      });
      for (const { id, userRoles } of users) {
        const names = userRoles.map(({ role }) => role.name).sort();
        this.roles.set(id, names.join(',') || 'no_role');
      }
    }
    return (id) => {
      if (id === null) return null;
      return id === this.me ? 'self' : (this.roles.get(id) ?? 'deleted_account');
    };
  }
}
