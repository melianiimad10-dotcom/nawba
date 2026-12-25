'use client';

import { ORGANIZATION_KINDS, type OrganizationKind } from '@nawba/shared';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { FormFeedback } from '@/components/ui/form-feedback';
import type { Locale } from '@/lib/i18n/locales';
import { WORDS } from '@/lib/vocabulary';
import { startCopy } from './copy';

/** Four choices, each shown with the words that the menus will use. */
export function KindForm({ current, locale }: { current: OrganizationKind; locale: Locale }) {
  const t = startCopy[locale];
  const router = useRouter();
  const [kind, setKind] = useState(current);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<'saved' | 'failed' | null>(null);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setResult(null);
    const saved = await fetch('/api/organizations/kind', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind }),
    }).then(
      ({ ok }) => ok,
      () => false,
    );
    setPending(false);
    setResult(saved ? 'saved' : 'failed');
    if (saved) router.refresh();
  }

  return (
    <form onSubmit={save}>
      <fieldset className="start-kinds">
        <legend className="sr-only">{t.kindLegend}</legend>
        {ORGANIZATION_KINDS.map((value) => {
          const words = WORDS[value][locale];
          return (
            <label key={value}>
              <input
                type="radio"
                name="kind"
                value={value}
                checked={kind === value}
                onChange={() => {
                  setKind(value);
                  setResult(null);
                }}
              />
              <span>
                <strong>{words.kind}</strong>
                {[words.people, words.groups, words.places].join(locale === 'ar' ? '، ' : ', ')}
              </span>
            </label>
          );
        })}
      </fieldset>
      <Button type="submit" variant="secondary" loading={pending} disabled={pending}>
        {pending ? t.saving : t.save}
      </Button>
      <FormFeedback
        error={result === 'failed' ? t.failed : null}
        success={result === 'saved' ? t.saved : null}
      />
    </form>
  );
}
