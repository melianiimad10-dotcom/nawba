import { aboutCopy } from './copy';

/** Same content in each language: lengths of the lists, and no empty text. */
const shape = (value: unknown): unknown =>
  Array.isArray(value) ? value.map(shape) : typeof value === 'string' ? value.trim() !== '' : value;

describe('aboutCopy', () => {
  it.each(['en', 'ar'] as const)('says as much in %s as in French', (locale) => {
    const both = [aboutCopy.fr, aboutCopy[locale]].map((copy) =>
      Object.entries(copy).map(([key, value]) => [key, shape(value)]),
    );
    expect(both[1]).toEqual(both[0]);
  });
});
