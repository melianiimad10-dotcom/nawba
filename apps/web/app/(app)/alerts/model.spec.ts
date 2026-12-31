import { ALERT_RULES, type AlertDto, type AlertFacts, type AlertRule } from '@nawba/shared';
import { alertsCopy } from './copy';
import { conclusionOf, groupAlerts, readPeriod, recordDetails, sentenceOf } from './model';

const zone = 'Africa/Algiers';
const facts: Record<AlertRule, AlertFacts> = {
  device_burst: {
    people: 3,
    times: 2,
    from: Date.parse('2026-12-02T06:58:00Z'),
    to: Date.parse('2026-12-02T07:01:00Z'),
  },
  device_regular: { people: 2, days: 4 },
  two_branches: { km: 351, minutes: 20 },
  typed_own: { count: 1 },
  typed_many: { people: 1, count: 12, days: 6 },
  impossible_order: { count: 2 },
  long_presence: { hours: 17 },
  same_minute: { days: 9, entry: '08:03', exit: '16:58' },
  refused_scans: {
    count: 5,
    from: Date.parse('2026-12-02T07:00:00Z'),
    to: Date.parse('2026-12-02T07:10:00Z'),
  },
};
const names = Object.keys(ALERT_RULES) as AlertRule[];

describe('alerts model', () => {
  it('writes the sentence from the facts, in local time', () => {
    const alert = { rule: 'device_burst' as const, facts: facts.device_burst };
    expect(sentenceOf(alert, 'fr', zone, alertsCopy.fr)).toBe(
      'Le même téléphone a pointé pour 3 personnes entre 07:58 et 08:01. C’est arrivé 2 fois dans le mois.',
    );
    const once = { ...alert, facts: { ...alert.facts, times: 1 } };
    expect(sentenceOf(once, 'fr', zone, alertsCopy.fr)).toMatch(/08:01\.$/);
  });

  it.each(['fr', 'en', 'ar'] as const)('has a full text for every rule in %s', (locale) => {
    const t = alertsCopy[locale];
    for (const rule of names) {
      const sentence = sentenceOf({ rule, facts: facts[rule] }, locale, zone, t);
      expect(sentence).not.toMatch(/[{}]|undefined|NaN/);
      expect(t.rules[rule]).toBeTruthy();
      expect(t.checks[rule].length).toBeGreaterThan(0);
    }
  });

  it.each(['en', 'ar'] as const)('uses the same figures in %s as in French', (locale) => {
    const marks = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
    for (const rule of names) {
      expect(marks(alertsCopy[locale].sentences[rule])).toEqual(
        marks(alertsCopy.fr.sentences[rule]),
      );
    }
  });

  it('reads the period of the address, or the last 31 days', () => {
    const today = '2026-12-24';
    const asked = { from: '2026-12-01', to: '2026-12-10' };
    const usual = { from: '2026-11-24', to: today };
    expect(readPeriod(asked, today)).toEqual(asked);
    for (const wrong of [
      {},
      { from: '2026-12-10', to: '2026-12-01' },
      { from: '2026-01-01', to: '2026-12-01' },
      { from: '2026-02-31', to: '2026-03-02' },
    ]) {
      expect(readPeriod(wrong, today)).toEqual(usual);
    }
  });

  it('orders the groups and drops the empty ones', () => {
    const alert = (key: string, severity: AlertDto['severity']) => ({ key, severity }) as AlertDto;
    const groups = groupAlerts([alert('c', 'info'), alert('a', 'first'), alert('b', 'info')]);
    expect(groups.map(({ severity, alerts }) => [severity, alerts.length])).toEqual([
      ['first', 1],
      ['info', 2],
    ]);
  });

  it('names nobody when the server names nobody', () => {
    const t = alertsCopy.fr;
    const record = {
      id: '1',
      kind: 'punch' as const,
      what: 'check_in',
      source: 'manual',
      at: '2026-12-02T07:00:00Z',
      personName: null,
      branchName: null,
      typed: true,
      typedByName: null,
    };
    expect(recordDetails(record, t)).toEqual(['Entrée', 'à la main', 'saisi par un responsable']);
    const review = { verdict: 'explained' as const, note: 'x', at: record.at, byName: null, newRecords: 0 };
    expect(conclusionOf(review, 'fr', zone, t)).toBe('Expliqué, le 2 décembre 2026');
  });
});
