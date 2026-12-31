import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { HIDDEN_PAGES } from '../vocabulary';
import { hiddenInGuide, FEATURE_GROUPS, FEATURES, guideTexts, plain } from '.';
import { featuresMarkdown } from './markdown';

const WEB = resolve(__dirname, '../..');

describe('guide', () => {
  it('applies school exclusions to nested routes, keeping unrelated pages available', () => {
    const school = [...HIDDEN_PAGES.school];
    expect(hiddenInGuide('/cameras/manage', school)).toBe(true);
    expect(hiddenInGuide('/payroll', school)).toBe(true);
    expect(hiddenInGuide('/roll-call', school)).toBe(false);
    expect(hiddenInGuide('/cameras-extra', school)).toBe(false);
    expect(hiddenInGuide(null, school)).toBe(false);
    expect(hiddenInGuide('/cameras/manage', [...HIDDEN_PAGES.company])).toBe(false);
  });

  it('describes every feature completely in the three languages', () => {
    for (const texts of Object.values(guideTexts)) {
      expect(Object.keys(texts)).toHaveLength(FEATURES.length);
      for (const { id } of FEATURES) {
        const { name, what, how } = texts[id];
        expect([name, what, ...how].every((text) => text.trim().length > 2)).toBe(true);
        expect(how.length).toBe(guideTexts.fr[id].how.length);
        expect(Boolean(texts[id].limit)).toBe(Boolean(guideTexts.fr[id].limit));
      }
    }
    expect(new Set(FEATURES.map(({ group }) => group)).size).toBe(FEATURE_GROUPS.length);
  });

  it('only links to pages that exist', () => {
    for (const { href } of FEATURES) {
      if (!href) continue;
      const found = ['(app)', '(control)'].some((folder) =>
        existsSync(resolve(WEB, `app/${folder}${href}/page.tsx`)),
      );
      expect([href, found]).toEqual([href, true]);
    }
  });

  it('is the source of docs/FONCTIONNALITES.md', () => {
    const file = readFileSync(resolve(WEB, '../../docs/FONCTIONNALITES.md'), 'utf8');
    expect(file.replace(/\r\n/g, '\n')).toBe(featuresMarkdown());
  });

  it('searches without accents', () => {
    expect(plain('Congés')).toBe('conges');
  });
});
