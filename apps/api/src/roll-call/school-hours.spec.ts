import { lessonStart } from '../../prisma/school-hours';

describe('lessonStart of the fictional school', () => {
  it.each([
    [8 * 60 + 15, 480],
    [15 * 60, 480],
    [16 * 60 + 10, 930],
    [45, 0],
    [5, 0],
    [23 * 60 + 40, 1380],
  ])('at minute %i, lessons start at %i', (minute, expected) => {
    expect(lessonStart(minute)).toBe(expected);
  });
});
