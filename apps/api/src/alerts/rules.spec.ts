import {
  ALERT_LIMITS,
  findAlerts,
  type AlertInput,
  type AlertPunch,
  type AlertRefusal,
} from '@nawba/shared';

const HOUR = 3_600_000;
const places: AlertInput['places'] = new Map([
  ['algiers', { latitude: 36.7538, longitude: 3.0588 }],
  ['oran', { latitude: 35.6971, longitude: -0.6308 }],
  ['next-door', { latitude: 36.7548, longitude: 3.0598 }],
  ['unknown', { latitude: null, longitude: null }],
]);
let last = 0;
const nextId = () => `id-${String((last += 1)).padStart(5, '0')}`;
/** Algiers is one hour ahead of UTC, all year. */
const at = (local: string) => Date.parse(`2026-11-${local.replace(' ', 'T')}:00+01:00`);
const dayOf = (day: number) => String(day).padStart(2, '0');

function punch(employeeId: string, local: string, more: Partial<AlertPunch> = {}): AlertPunch {
  const time = at(local);
  return {
    id: nextId(),
    employeeId,
    branchId: 'algiers',
    type: 'check_in',
    source: 'web',
    at: time,
    recordedAt: time,
    typedBy: null,
    typedByEmployee: null,
    device: null,
    ...more,
  };
}
function refusal(local: string, more: Partial<AlertRefusal> = {}): AlertRefusal {
  return {
    id: nextId(),
    employeeId: 'amina',
    branchId: 'algiers',
    homeBranchId: 'algiers',
    result: 'expired',
    at: at(local),
    recordedAt: at(local),
    ...more,
  };
}
const run = (punches: AlertPunch[], refusals: AlertRefusal[] = []) =>
  findAlerts({ timezone: 'Africa/Algiers', punches, refusals, places });
const rules = (punches: AlertPunch[], refusals: AlertRefusal[] = []) =>
  run(punches, refusals).map(({ rule }) => rule);
/** Different times every day, so that only the rule under test can fire. */
const workday = (employeeId: string, day: number, more: Partial<AlertPunch> = {}) => [
  punch(employeeId, `${dayOf(day)} 08:${dayOf(day)}`, more),
  punch(employeeId, `${dayOf(day)} 16:${dayOf(day)}`, { ...more, type: 'check_out' }),
];
const days = (count: number) => Array.from({ length: count }, (_, index) => index + 1);

describe('one device, several people', () => {
  const device = 'phone';
  const queue = (minutes: string[], people = ['amina', 'bilal', 'carim']) =>
    people.map((id, index) => punch(id, `02 ${minutes[index]}`, { device }));

  it('fires for three people within ten minutes, with the facts', () => {
    const [alert, ...others] = run(queue(['07:58', '07:59', '08:01']));
    expect(others).toEqual([]);
    expect(alert).toMatchObject({
      rule: 'device_burst',
      facts: { people: 3, from: at('02 07:58'), to: at('02 08:01'), times: 1 },
      people: ['amina', 'bilal', 'carim'],
    });
  });

  it('stays silent one minute later, for two people, or on separate devices', () => {
    expect(rules(queue(['07:58', '07:59', '08:09']))).toEqual([]);
    expect(rules(queue(['07:58', '07:59'], ['amina', 'bilal']))).toEqual([]);
    const separate = queue(['07:58', '07:59', '08:01']).map((p) => ({ ...p, device: p.employeeId }));
    expect(rules(separate)).toEqual([]);
  });

  it('asks one question for a month of repeated groups', () => {
    const punches = days(6).flatMap((day) =>
      ['amina', 'bilal', 'carim'].map((id) => punch(id, `${dayOf(day)} 08:00`, { device })),
    );
    const alerts = run(punches);
    const burst = alerts.find(({ rule }) => rule === 'device_burst');
    expect(burst?.facts.times).toBe(6);
    // The regular use of the same device is marked as already said.
    expect(alerts.filter(({ coveredBy }) => !coveredBy)).toEqual([burst]);
  });

  it('fires for two people from the third day each', () => {
    const shared = (count: number) =>
      days(count).flatMap((day) => [
        punch('amina', `${dayOf(day)} 08:00`, { device }),
        punch('bilal', `${dayOf(day)} 20:00`, { device }),
      ]);
    expect(run(shared(3))[0]).toMatchObject({
      rule: 'device_regular',
      facts: { people: 2, days: 3 },
    });
    expect(rules(shared(2))).toEqual([]);
  });

  it('keeps its identity when the month goes on', () => {
    const month = days(8).flatMap((day) => [
      punch('amina', `${dayOf(day)} 08:00`, { device }),
      punch('bilal', `${dayOf(day)} 20:00`, { device }),
    ]);
    expect(run(month)[0].identity).toBe(run(month.slice(0, 6))[0].identity);
  });
});

describe('two branches', () => {
  const trip = (hour: string, branchId: string, more: Partial<AlertPunch> = {}) => [
    punch('amina', '02 08:00'),
    punch('amina', `02 ${hour}`, { branchId, type: 'check_out', ...more }),
  ];

  it('fires when the road is longer than the time', () => {
    const [alert] = run(trip('09:00', 'oran'));
    expect(alert).toMatchObject({ rule: 'two_branches', facts: { minutes: 60 } });
    expect(alert.facts.km).toBeGreaterThan(330);
    expect(alert.branchIds).toEqual(['algiers', 'oran']);
  });

  it.each([
    ['enough time for the road', trip('12:00', 'oran')],
    ['a neighbouring branch', trip('08:01', 'next-door')],
    ['a branch without a position', trip('08:01', 'unknown')],
    ['a typed punch, which proves no place', trip('08:30', 'oran', { source: 'manual' })],
  ])('stays silent for %s', (_, punches) => {
    expect(rules(punches)).toEqual([]);
  });

  it('counts a code of the other branch, read there and refused', () => {
    const scan = refusal('02 08:20', { result: 'wrong_branch', branchId: 'oran' });
    expect(rules([punch('amina', '02 08:00')], [scan])).toEqual(['two_branches']);
  });
});

describe('punches typed by hand', () => {
  const typed = { source: 'manual', typedBy: 'boss', typedByEmployee: 'boss-employee' };
  const month = (count: number, id = 'amina') =>
    days(count).flatMap((day) => workday(id, day, typed));

  it('fires on the fifth day for the same person, not before', () => {
    expect(run(month(5))).toMatchObject([
      { rule: 'typed_many', facts: { people: 1, count: 10, days: 5 } },
    ]);
    expect(rules(month(4))).toEqual([]);
  });

  it('groups the people of one branch in one question', () => {
    const alerts = run([...month(5), ...month(6, 'bilal'), ...month(1, 'carim')]);
    expect(alerts).toMatchObject([{ rule: 'typed_many', people: ['amina', 'bilal'] }]);
  });

  it('always shows a manager who types their own', () => {
    expect(rules(month(1, 'boss-employee'))).toEqual(['typed_own']);
    // Punching for oneself, the ordinary way, is not typing.
    expect(rules(workday('boss-employee', 1))).toEqual([]);
  });
});

describe('order and length of presences', () => {
  it.each([
    ['two entries', [punch('a', '02 08:00'), punch('a', '02 12:00')]],
    ['an exit alone', [punch('a', '02 17:00', { type: 'check_out' })]],
    ['the end of a break never started', [
      punch('a', '02 08:00'),
      punch('a', '02 12:00', { type: 'break_end' }),
    ]],
  ])('fires for %s', (_, punches) => {
    expect(rules(punches)).toEqual(['impossible_order']);
  });

  it('groups the oddities of one day', () => {
    const late = (hour: string, type: string) => punch('a', `02 ${hour}`, { type });
    const [alert, ...others] = run([
      late('12:00', 'break_start'),
      late('13:00', 'break_end'),
      late('17:00', 'check_out'),
    ]);
    expect(others).toEqual([]);
    expect(alert.facts.count).toBe(3);
  });

  it('stays silent for ordinary days, a night, and a forgotten exit', () => {
    const night = [punch('n', '02 22:00'), punch('n', '03 06:00', { type: 'check_out' })];
    const forgotten = [punch('f', '02 08:00'), ...workday('f', 3)];
    const breaks = [
      punch('b', '02 08:00'),
      punch('b', '02 10:00', { type: 'temporary_exit' }),
      punch('b', '02 10:20', { type: 'return' }),
      punch('b', '02 12:00', { type: 'break_start' }),
      punch('b', '02 13:00', { type: 'break_end' }),
      punch('b', '02 17:00', { type: 'check_out' }),
    ];
    expect(rules([...night, ...forgotten, ...breaks])).toEqual([]);
  });

  it('fires above sixteen hours of presence, not at sixteen', () => {
    const until = (local: string) => [
      punch('a', '02 08:00'),
      punch('a', local, { type: 'check_out' }),
    ];
    expect(run(until('03 01:30'))).toMatchObject([
      { rule: 'long_presence', facts: { hours: 17 } },
    ]);
    expect(rules(until('03 00:00'))).toEqual([]);
  });
});

describe('the same minutes', () => {
  const fixed = (count: number, more: Partial<AlertPunch> = {}) =>
    days(count).flatMap((day) => [
      punch('amina', `${dayOf(day)} 08:03`, more),
      punch('amina', `${dayOf(day)} 16:58`, { ...more, type: 'check_out' }),
    ]);

  it('fires on the eighth day, with the local clock times', () => {
    expect(run(fixed(8))).toMatchObject([
      { rule: 'same_minute', facts: { days: 8, entry: '08:03', exit: '16:58' } },
    ]);
    expect(rules(fixed(7))).toEqual([]);
  });

  it('stays silent when only the entry is regular', () => {
    const punches = days(20).flatMap((day) => [
      punch('amina', `${dayOf(day)} 08:00`),
      punch('amina', `${dayOf(day)} 17:${dayOf(day)}`, { type: 'check_out' }),
    ]);
    expect(rules(punches)).toEqual([]);
  });

  it('leaves typed days to the rule about typing', () => {
    const typed = { source: 'manual', typedBy: 'boss' };
    expect(rules(fixed(8, typed))).toEqual(['typed_many']);
  });
});

describe('refused scans', () => {
  const scans = (count: number) => days(count).map((n) => refusal(`02 08:${dayOf(n)}`));

  it('fires on the fifth of the day, not on the fourth or over two days', () => {
    expect(run([], scans(5))).toMatchObject([{ rule: 'refused_scans', facts: { count: 5 } }]);
    expect(rules([], scans(4))).toEqual([]);
    expect(rules([], [...scans(4), refusal('03 08:00')])).toEqual([]);
  });
});

describe('the engine', () => {
  it('does not depend on the order of the records', () => {
    const punches = days(9).flatMap((day) => [
      punch('amina', `${dayOf(day)} 08:00`, { device: 'phone' }),
      punch('bilal', `${dayOf(day)} 08:01`, { device: 'phone' }),
    ]);
    const identities = (list: AlertPunch[]) => run(list).map(({ identity }) => identity).sort();
    expect(identities([...punches].reverse())).toEqual(identities(punches));
  });

  it('separates months in local time', () => {
    // 23:30 UTC on 31 October is already November in Algiers.
    const early = { ...punch('amina', '01 00:30'), device: 'phone' };
    expect(new Date(early.at).getUTCMonth()).toBe(9);
    const punches = [early, ...['bilal', 'carim'].map((id) => punch(id, '01 00:35', { device: 'phone' }))];
    expect(run(punches)[0].identity).toBe('device_burst|phone|2026-11');
  });

  it('never looks further back than the two days loaded before a month', () => {
    expect(ALERT_LIMITS.presenceSearchHours * HOUR).toBeLessThan(48 * HOUR);
  });
});
