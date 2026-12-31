import type { OrganizationKind } from '@nawba/shared';
import type { Locale } from '@/lib/i18n/locales';
import { decisionSentence, othersSentence, peopleSentence, type Phase } from './words';

const COUNTS = [0, 1, 2, 3, 11, 100];
const say = (
  predicate: 'here' | 'missing' | 'late',
  locale: Locale,
  kind: OrganizationKind = 'school',
  phase: Phase = 'today',
) => COUNTS.map((count) => peopleSentence(predicate, count, { phase, kind, locale }));

describe('people sentences', () => {
  it('agrees in French, where 0 is singular', () => {
    expect(say('here', 'fr')).toEqual([
      'élève est là',
      'élève est là',
      'élèves sont là',
      'élèves sont là',
      'élèves sont là',
      'élèves sont là',
    ]);
    expect(say('missing', 'fr', 'factory').slice(1, 3)).toEqual([
      'ouvrier attendu n’est pas arrivé',
      'ouvriers attendus ne sont pas arrivés',
    ]);
    expect(say('late', 'fr', 'restaurant').slice(1, 3)).toEqual([
      'équipier est arrivé en retard',
      'équipiers sont arrivés en retard',
    ]);
  });

  it('agrees in English, where 0 is plural', () => {
    expect(say('here', 'en')).toEqual([
      'students are here',
      'student is here',
      'students are here',
      'students are here',
      'students are here',
      'students are here',
    ]);
    expect(say('missing', 'en', 'company')[1]).toBe('employee has not arrived');
  });

  it('uses the Arabic singular, dual, plural and accusative', () => {
    expect(say('here', 'ar')).toEqual([
      'تلميذ حاضر',
      'تلميذ حاضر',
      'تلميذان حاضران',
      'تلاميذ حاضرون',
      'تلميذًا حاضرون',
      'تلميذ حاضرون',
    ]);
    expect(say('missing', 'ar', 'factory')).toEqual([
      'عامل لم يصل بعد',
      'عامل لم يصل بعد',
      'عاملان لم يصلا بعد',
      'عمال لم يصلوا بعد',
      'عاملًا لم يصلوا بعد',
      'عامل لم يصلوا بعد',
    ]);
  });

  it('speaks in the past about a past day', () => {
    expect(say('here', 'fr', 'school', 'past')[2]).toBe('élèves sont venus');
    expect(say('missing', 'en', 'school', 'past')[1]).toBe('student did not come');
    expect(say('missing', 'ar', 'school', 'past')[2]).toBe('تلميذان لم يحضرا');
  });
});

describe('decisions and other names', () => {
  it('counts the requests', () => {
    expect(COUNTS.map((count) => decisionSentence(count, 'fr'))).toEqual([
      'demande attend votre décision',
      'demande attend votre décision',
      ...Array(4).fill('demandes attendent votre décision'),
    ]);
    expect(decisionSentence(1, 'en')).toBe('request waits for your decision');
    expect([1, 2, 3, 11, 100].map((count) => decisionSentence(count, 'ar'))).toEqual([
      'طلب ينتظر قرارك',
      'طلبان ينتظران قرارك',
      'طلبات تنتظر قرارك',
      'طلبًا ينتظر قرارك',
      'طلب ينتظر قرارك',
    ]);
  });

  it('counts the names that are not shown', () => {
    expect([1, 2, 11].map((count) => othersSentence(count, 'fr'))).toEqual([
      'et 1 autre',
      'et 2 autres',
      'et 11 autres',
    ]);
    expect(othersSentence(100, 'en')).toBe('and 100 others');
    expect([1, 2, 11].map((count) => othersSentence(count, 'ar'))).toEqual([
      'وواحد آخر',
      'واثنان آخران',
      'و11 آخرون',
    ]);
  });
});
