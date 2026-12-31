import { arrange, wallCommand } from './arrangement';

const press = (code: string, keys = {}) => ({
  code,
  ctrlKey: false,
  altKey: false,
  metaKey: false,
  ...keys,
});

describe('wall arrangement', () => {
  it.each([
    [0, 1, 1],
    [1, 1, 1],
    [2, 2, 1],
    [4, 2, 2],
    [5, 3, 2],
    [9, 3, 3],
  ])('fits %i cameras in %i columns and %i rows', (count, columns, rows) => {
    expect(arrange(count, 'auto', 1)).toMatchObject({ columns, rows, pages: 1 });
  });

  it('pages a fixed grid and keeps its shape', () => {
    expect(arrange(6, 4, 2)).toEqual({
      columns: 2,
      rows: 2,
      page: 2,
      pages: 2,
      start: 4,
      end: 6,
    });
  });

  it('comes back to an existing page when cameras disappear', () => {
    expect(arrange(3, 1, 9)).toMatchObject({ page: 3, start: 2, end: 3 });
    expect(arrange(0, 9, 4)).toMatchObject({ page: 1, start: 0, end: 0 });
  });
});

describe('wall keyboard', () => {
  it('reads physical keys, so every keyboard language works', () => {
    expect(wallCommand(press('Digit3'))).toEqual({ type: 'enlarge', index: 2 });
    expect(wallCommand(press('Numpad9'))).toEqual({ type: 'enlarge', index: 8 });
    expect(wallCommand(press('KeyF'))).toEqual({ type: 'fullScreen' });
    expect(wallCommand(press('Escape'))).toEqual({ type: 'back' });
  });

  it('leaves the browser shortcuts alone', () => {
    expect(wallCommand(press('KeyF', { ctrlKey: true }))).toBeNull();
    expect(wallCommand(press('Digit0'))).toBeNull();
  });
});
