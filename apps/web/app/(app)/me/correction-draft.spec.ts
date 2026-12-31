import { createCorrectionSchema } from '@nawba/shared';
import { correctionPayload } from './correction-draft';

const draft = {
  type: 'check_out',
  date: '2026-07-01',
  time: '17:05',
  reason: '  Forgot to punch out  ',
} as const;

describe('correctionPayload', () => {
  it.each([
    ['Africa/Algiers', '2026-07-01T16:05:00.000Z'],
    ['Europe/Paris', '2026-07-01T15:05:00.000Z'],
  ])('reads the time on the clock of %s', (timezone, occurredAt) => {
    const payload = correctionPayload(draft, timezone);
    expect(payload).toEqual({ type: 'check_out', occurredAt, reason: 'Forgot to punch out' });
    expect(createCorrectionSchema.safeParse(payload).success).toBe(true);
  });

  it('keeps an hour after midnight on the right day', () => {
    const payload = correctionPayload({ ...draft, time: '00:30' }, 'Africa/Algiers');
    expect(payload.occurredAt).toBe('2026-06-30T23:30:00.000Z');
  });
});
