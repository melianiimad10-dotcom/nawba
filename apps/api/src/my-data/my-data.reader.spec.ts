import { MY_DATA_PARTS, MY_DATA_TEXT, MY_DATA_LOCALES } from '@nawba/shared';
import { allowedDetails } from './my-data.activity';
import { clock } from './my-data.attendance';
import { People, readRows, type Batch, type Db } from './my-data.reader';
import { toPart } from './my-data.service';

/** A table of `size` rows read like Prisma does with a cursor. */
function table(size: number) {
  const rows = Array.from({ length: size }, (_, index) => ({ id: String(index) }));
  const page = jest.fn(async ({ take, skip = 0, cursor }: Batch) => {
    const start = cursor ? rows.findIndex(({ id }) => id === cursor.id) + skip : 0;
    return rows.slice(start, start + take);
  });
  return { page, count: async () => size };
}
const ids = (rows: { id: string }[]) => rows.map(({ id }) => id);

describe('readRows', () => {
  it('reads every row once, in batches', async () => {
    const { count, page } = table(1201);
    const result = await readRows(count, page, ids);
    expect(result.total).toBe(1201);
    expect(new Set(result.items).size).toBe(1201);
    expect(page.mock.calls.map(([batch]) => batch.take)).toEqual([500, 500, 500]);
  });

  it('keeps the newest rows and the real total when it must cut', async () => {
    const { count, page } = table(1200);
    const rows = await readRows(count, page, ids, 700);
    expect(rows.items).toHaveLength(700);
    expect(rows.items[0]).toBe('0');
    const part = toPart('attendanceEvents', 'en', rows);
    expect(part).toMatchObject({ total: 1200, included: 700, complete: false });
  });

  it('asks for nothing when the table is empty', async () => {
    const { count, page } = table(0);
    const part = toPart('devices', 'fr', await readRows(count, page, ids));
    expect(part).toMatchObject({ total: 0, included: 0, complete: true });
    expect(page).not.toHaveBeenCalled();
  });
});

describe('People', () => {
  it('describes others by their roles and asks once', async () => {
    const findMany = jest.fn().mockResolvedValue([
      { id: 'boss', userRoles: [{ role: { name: 'hr_manager' } }, { role: { name: 'accountant' } }] },
      { id: 'none', userRoles: [] },
    ]);
    const people = new People({ user: { findMany } } as unknown as Db, 'me');
    const who = await people.load(['me', 'boss', 'boss', 'none', null]);
    expect(findMany.mock.calls[0][0].where).toEqual({ id: { in: ['boss', 'none'] } });
    expect(['me', 'boss', 'none', 'gone', null].map(who)).toEqual([
      'self',
      'accountant,hr_manager',
      'no_role',
      'deleted_account',
      null,
    ]);
    await people.load(['boss', 'me']);
    expect(findMany).toHaveBeenCalledTimes(1);
  });
});

describe('allowedDetails', () => {
  it('keeps listed values only', () => {
    const swap = { status: 'approved', requesterId: 'a', assignments: [{ employeeId: 'b' }] };
    expect(allowedDetails('shift_swap', swap)).toEqual({ status: 'approved' });
    expect(allowedDetails('user', { employeeId: 'b' })).toBeNull();
  });

  it.each([null, 'text', ['a']])('reads nothing from %j', (value) => {
    expect(allowedDetails('employee', value)).toBeNull();
  });

  it('reads nothing from an unknown type of entry', () => {
    expect(allowedDetails('camera', { name: 'Door' })).toBeNull();
  });
});

describe('texts', () => {
  it('describes every part in each language', () => {
    for (const locale of MY_DATA_LOCALES)
      for (const name of MY_DATA_PARTS)
        expect(MY_DATA_TEXT[locale][name].every((text) => text.length > 0)).toBe(true);
  });

  it.each([
    [0, '00:00'],
    [485, '08:05'],
    [1440, '00:00'],
  ])('writes minute %i as %s', (minutes, text) => expect(clock(minutes)).toBe(text));
});
