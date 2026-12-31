import { describe as describeNotification } from './describe';

const read = (kind: string, data: Record<string, unknown> | null = null) =>
  describeNotification({ kind, data }, 'fr', (date) => date);

describe('describe', () => {
  it('says what a reminder is about and where to act', () => {
    expect(read('attendance.missing_checkout', { date: '2026-12-24' })).toEqual({
      detail: 'Le 2026-12-24. Demandez une correction dans Mon espace.',
      href: '/me',
    });
    expect(
      read('attendance.missing_checkouts', { date: '2026-12-24', count: 2, branchName: 'Oran' }),
    ).toEqual({
      detail: '2 personne(s) le 2026-12-24, Oran.',
      href: '/reports?from=2026-12-24&to=2026-12-24',
    });
    expect(
      read('hr.deadline.contract', { title: 'CDD', employeeName: 'Amina', due: '2027-01-10' }),
    ).toEqual({ detail: 'CDD, Amina : 2027-01-10.', href: '/hr' });
  });

  it.each([
    ['leave.requested', '/requests'],
    ['leave.approved', '/me'],
    ['attendance.correction.rejected', '/me'],
    ['swap.waiting_manager', '/swaps'],
    ['account.password_reset_issued', null],
  ])('sends %s to %s', (kind, href) => {
    expect(read(kind).href).toBe(href);
  });
});

describe('notification calendar dates', () => {
  it.each([undefined, null, '', 'bad', '2026-02-29', '2026-04-31', '2026-13-01', 10])(
    'omits an unusable day %s',
    (date) => {
      const format = jest.fn(() => 'unexpected');
      const result = describeNotification(
        { kind: 'attendance.missing_checkouts', data: { date } },
        'en',
        format,
      );
      expect(format).not.toHaveBeenCalled();
      expect(result.href).toBe('/reports');
      expect(result.detail).toContain('—');
    },
  );
  it('retains a real leap day', () => {
    expect(read('attendance.missing_checkouts', { date: '2028-02-29' }).href).toBe(
      '/reports?from=2028-02-29&to=2028-02-29',
    );
  });
});
