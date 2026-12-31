import type { AttendanceEventType, MyAttendanceDayDto } from '@nawba/shared';
import { nowAnswer, waitingAnswer } from './me-now';

const time = (iso: string) => iso.slice(11, 16);
const day = (
  status: MyAttendanceDayDto['status'],
  punches: Array<[AttendanceEventType, string]> = [],
  checkOutAt: string | null = null,
) => ({
  status,
  checkInAt: punches[0] ? `2026-03-02T${punches[0][1]}:00Z` : null,
  checkOutAt,
  events: punches
    .map(([type, at], id) => ({
      id: String(id),
      employeeId: 'e',
      type,
      source: 'web' as const,
      occurredAt: `2026-03-02T${at}:00Z`,
    }))
    .reverse(),
});

describe('nowAnswer', () => {
  const arrived: [AttendanceEventType, string] = ['check_in', '08:02'];
  it('says yes with the time of arrival, also after a break', () => {
    expect(nowAnswer(day('missing_checkout', [arrived]), 'fr', time)).toBe(
      'Oui, votre arrivée est enregistrée à 08:02.',
    );
    const back = day('missing_checkout', [arrived, ['break_start', '12:00'], ['break_end', '12:30']]);
    expect(nowAnswer(back, 'en', time)).toBe('Yes, your arrival is recorded at 08:02.');
    expect(nowAnswer(back, 'ar', time)).toBe('نعم، سُجّل وصولك على الساعة 08:02.');
  });

  it('names a break, an exit and the end of the day', () => {
    const on = (type: AttendanceEventType) =>
      nowAnswer(day('missing_checkout', [arrived, [type, '12:00']]), 'fr', time);
    expect(on('break_start')).toBe('Oui, et vous êtes en pause depuis 12:00.');
    expect(on('temporary_exit')).toBe('Oui, avec une sortie temporaire à 12:00.');
    expect(nowAnswer(day('present', [arrived], '2026-03-02T17:00:00Z'), 'fr', time)).toBe(
      'Votre journée est terminée : sortie à 17:00.',
    );
  });

  it('separates a missing arrival from leave and rest', () => {
    const answers = (['absent', 'on_leave', 'off'] as const).map((status) =>
      nowAnswer(day(status), 'fr', time),
    );
    expect(new Set(answers).size).toBe(3);
    expect(answers[0]).toMatch(/^Non/);
  });

  it('never calls a kept punch recorded', () => {
    expect(waitingAnswer('fr', '08:02')).toBe(
      'Pointage de 08:02 gardé sur cet appareil, pas encore envoyé.',
    );
  });
});
