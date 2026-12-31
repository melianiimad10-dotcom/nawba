import { codesOf, EXAMPLE, situationOf } from './notebook';

const changeSara = () =>
  EXAMPLE.map((line) => (line.name === 'Sara' ? { ...line, time: '08:45' } : line));

describe('example notebook', () => {
  const written = codesOf(EXAMPLE);
  const kept = written[3];

  it('is intact at the start', () => {
    expect(situationOf(EXAMPLE, written, kept).situation).toBe('intact');
  });

  it('shows a change from its line to the end', () => {
    expect(situationOf(changeSara(), written, kept)).toEqual({
      situation: 'changed',
      firstWrong: 1,
    });
    const now = codesOf(changeSara());
    expect(now.map((code, index) => code === written[index])).toEqual([
      true,
      false,
      false,
      false,
    ]);
  });

  it('looks right once every code is made again, except for the phone', () => {
    const lines = changeSara();
    expect(situationOf(lines, codesOf(lines), kept).situation).toBe('rewritten');
  });
});
