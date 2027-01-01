import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { AUDIT_AREAS } from '@nawba/shared';
import { changesOf } from './changes';
import { auditCopy } from './copy';

const API = resolve(__dirname, '../../../../api/src');
const t = auditCopy.fr;

/** Actions written as plain text in the API. Decisions are built from a word. */
function writtenActions(): Set<string> {
  const files = readdirSync(API, { recursive: true, encoding: 'utf8' }).filter(
    (name) => name.endsWith('.ts') && !/spec|test-helpers/.test(name),
  );
  const found = new Set<string>();
  const areas = AUDIT_AREAS.join('|');
  function collect(name: string) {
    for (const line of readFileSync(join(API, name), 'utf8').split('\n')) {
      if (!/action|audit\(/.test(line)) continue;
      for (const [, action] of line.matchAll(new RegExp(`['"]((?:${areas})\\.[a-z_.]+)['"]`, 'g'))) {
        found.add(action);
      }
    }
  }
  for (const name of files) collect(name);
  return found;
}

describe('audit log', () => {
  it('names every action of the API in three languages', () => {
    const written = [...writtenActions()];
    expect(written.length).toBeGreaterThan(30);
    for (const copy of Object.values(auditCopy)) {
      expect(written.filter((action) => !copy.actions[action])).toEqual([]);
    }
  });

  it('files every action under a known subject', () => {
    const areas = new Set<string>(AUDIT_AREAS);
    const lost = Object.keys(t.actions).filter((action) => !areas.has(action.split('.')[0]));
    expect(lost).toEqual([]);
  });

  it('keeps only what changed', () => {
    const before = { status: 'active', name: 'A', justified: true };
    const after = { status: 'inactive', name: 'A', justified: false };
    expect(changesOf({ before, after }, t)).toEqual([
      { field: 'Statut', before: 'active', after: 'inactive' },
      { field: 'Justifiée', before: 'oui', after: 'non' },
    ]);
  });

  it('separates an empty value from one that was not recorded', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    expect(changesOf({ before: null, after: { address: null, branchId: id } }, t)).toEqual([
      { field: 'Adresse', before: null, after: 'vide' },
      { field: 'Lieu', before: null, after: '#11111111' },
    ]);
  });
});
