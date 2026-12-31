import { parseTime } from './time';

describe('parseTime', () => {
  it.each([
    ['08:20', '08:20'],
    ['0820', '08:20'],
    ['8:20', '08:20'],
    ['08.20', '08:20'],
    ['8h20', '08:20'],
    ['8H20', '08:20'],
    [' 08:20 ', '08:20'],
    ['00:00', '00:00'],
    ['2359', '23:59'],
    ['٠٨٢٠', '08:20'],
    ['۰۸:۲۰', '08:20'],
    ['08：20', '08:20'],
  ])('reads %p as %p', (raw, time) => {
    expect(parseTime(raw)).toBe(time);
  });

  it.each([
    '',
    '0',
    '08',
    '082',
    '08:2',
    '8:5',
    '2400',
    '24:00',
    '08:60',
    '0860',
    '08:20:00',
    '08-20',
    'ab:cd',
    '-1:20',
    '08 20',
  ])('refuses %p', (raw) => {
    expect(parseTime(raw)).toBeNull();
  });

  it('never reads an unfinished "0820" as a time', () => {
    expect(['0', '08', '082'].map(parseTime)).toEqual([null, null, null]);
    expect(['0', '08', '08:', '08:2'].map(parseTime)).toEqual([null, null, null, null]);
  });
});
