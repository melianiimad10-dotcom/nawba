'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ORGANIZATION_KINDS, type OrganizationKind } from '@nawba/shared';
import { FormFeedback } from '@/components/ui/form-feedback';
import type { Locale } from '@/lib/i18n/locales';
import { WORDS } from '@/lib/vocabulary';
import type { RollCallCopy } from './copy';
import { send } from './use-roll-call';

/** For administrators: company, school, restaurant or factory. */
export function KindSetting({
  kind,
  locale,
  t,
}: {
  kind: OrganizationKind;
  locale: Locale;
  t: RollCallCopy;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ error?: string; success?: string }>({});

  async function choose(next: OrganizationKind) {
    setPending(true);
    const saved = await send('/api/organizations/kind', 'PUT', { kind: next });
    setMessage(saved ? { success: t.kind.saved } : { error: t.failed });
    setPending(false);
    if (saved) router.refresh();
  }

  return (
    <details className="roll-list roll-no-print">
      <summary>
        {t.kind.title} <b>{WORDS[kind][locale].kind}</b>
      </summary>
      <div className="roll-kind">
        <p>
          {t.kind.text} {t.kind.school}
        </p>
        <div className="roll-reasons" role="radiogroup" aria-label={t.kind.title}>
          {ORGANIZATION_KINDS.map((value) => (
            <label key={value}>
              <input
                type="radio"
                name="organization-kind"
                value={value}
                checked={kind === value}
                disabled={pending}
                onChange={() => void choose(value)}
              />
              <span>{WORDS[value][locale].kind}</span>
            </label>
          ))}
        </div>
        <FormFeedback {...message} />
      </div>
    </details>
  );
}
