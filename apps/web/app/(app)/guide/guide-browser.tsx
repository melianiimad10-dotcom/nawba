'use client';

import { useDeferredValue, useState } from 'react';
import { ButtonLink } from '@/components/ui/button-link';
import { Field } from '@/components/ui/field';
import { PageHeader } from '@/components/ui/page-header';
import { SegmentedControl } from '@/components/ui/segmented-control';
import {
  FEATURE_GROUPS,
  FEATURES,
  plain,
  type GuideTexts,
  type guideCopy,
} from '@/lib/guide';
import type { Messages } from '@/lib/i18n/types';

type Copy = (typeof guideCopy)['fr'];

export function GuideBrowser({
  roles,
  reachable,
  unused,
  about,
  roleNames,
  texts,
  t,
}: {
  roles: string[];
  reachable: string[];
  /** Pages this kind of establishment does not use. */
  unused: string[];
  /** Title of the page that explains Nawba in a minute. */
  about: string;
  roleNames: Messages['roles'];
  texts: GuideTexts;
  t: Copy;
}) {
  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const [query, setQuery] = useState('');
  const words = plain(useDeferredValue(query)).split(/\s+/).filter(Boolean);
  const shown = FEATURES.filter((feature) => {
    if (scope === 'mine') {
      if (!feature.roles.some((role) => roles.includes(role))) return false;
      if (feature.href && unused.includes(feature.href)) return false;
    }
    const { name, what, how, limit = '' } = texts[feature.id];
    const text = plain([name, what, ...how, limit].join(' '));
    return words.every((word) => text.includes(word));
  });
  return (
    <div className="stack">
      <PageHeader
        title={t.title}
        description={t.intro}
        actions={<ButtonLink href="/nawba">{about}</ButtonLink>}
      />
      <div className="guide-tools">
        <Field id="guide-search" label={t.search}>
          {(props) => (
            <input
              {...props}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          )}
        </Field>
        <SegmentedControl<'mine' | 'all'>
          ariaLabel={t.title}
          value={scope}
          onChange={setScope}
          options={[
            { value: 'mine', label: t.mine },
            { value: 'all', label: t.all },
          ]}
        />
        <p role="status">{t.count.replace('{n}', String(shown.length))}</p>
      </div>
      {shown.length === 0 ? <p>{t.none}</p> : null}
      {FEATURE_GROUPS.map((group) => {
        const features = shown.filter((feature) => feature.group === group);
        if (features.length === 0) return null;
        return (
          <section key={group} className="guide-group" aria-labelledby={`guide-${group}`}>
            <h2 id={`guide-${group}`}>{t.groups[group]}</h2>
            <div className="guide-grid">
              {features.map(({ id, href, roles: allowed }) => {
                const { name, what, how, limit } = texts[id];
                const page = href && `/${href.split('/')[1]}`;
                return (
                  <article key={id} className="ui-panel guide-card">
                    <h3>{name}</h3>
                    <p>{what}</p>
                    <ol>
                      {how.map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                    {limit ? (
                      <p className="guide-limit">
                        <strong>{t.limit}</strong> {limit}
                      </p>
                    ) : null}
                    <footer>
                      {allowed.length < 6 ? (
                        <p>
                          {t.reserved} : {allowed.map((role) => roleNames[role]).join(' · ')}
                        </p>
                      ) : null}
                      {href && page && reachable.includes(page) &&
                      allowed.some((role) => roles.includes(role)) ? (
                        <ButtonLink href={href} size="sm">
                          {t.open}
                        </ButtonLink>
                      ) : null}
                    </footer>
                  </article>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
