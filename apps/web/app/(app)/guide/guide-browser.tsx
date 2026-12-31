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
  hiddenInGuide,
  type GuideTexts,
  type FeatureGroup,
  type guideCopy,
} from '@/lib/guide';
import { canOpenFeature } from '@/lib/guide/access';
import type { Messages } from '@/lib/i18n/types';

type Copy = (typeof guideCopy)['fr'];

function useGuideBrowserState({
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
  const [groupFilter, setGroupFilter] = useState<FeatureGroup | null>(null);
  const words = plain(useDeferredValue(query)).split(/\s+/).filter(Boolean);
  const matches = FEATURES.filter((feature) => {
    if (scope === 'mine') {
      if (!feature.roles.some((role) => roles.includes(role))) return false;
      if (hiddenInGuide(feature.href, unused)) return false;
    }
    const { name, what, how, limit = '' } = texts[feature.id];
    const text = plain([name, what, ...how, limit, t.groups[feature.group]].join(' '));
    return words.every((word) => text.includes(word));
  });
  const shown = groupFilter ? matches.filter((feature) => feature.group === groupFilter) : matches;
  const counts = FEATURE_GROUPS.map((id) => ({
    id,
    count: matches.filter((feature) => feature.group === id).length,
  }));
  function clearFilters() {
    setQuery('');
    setGroupFilter(null);
    document.getElementById('guide-search')?.focus();
  }
  return {
    t,
    about,
    query,
    setQuery,
    setGroupFilter,
    scope,
    setScope,
    shown,
    groupFilter,
    matches,
    counts,
    clearFilters,
    roles,
    texts,
    roleNames,
    reachable,
    unused,
  };
}

function GuideFilters({
  t,
  query,
  setQuery,
  setGroupFilter,
  scope,
  setScope,
  shown,
  groupFilter,
  matches,
  counts,
  clearFilters,
}: ReturnType<typeof useGuideBrowserState>) {
  return (
    <>
      <div className="guide-tools">
        <Field id="guide-search" label={t.search}>
          {(props) => (
            <input
              {...props}
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setGroupFilter(null);
              }}
            />
          )}
        </Field>
        <SegmentedControl<'mine' | 'all'>
          ariaLabel={t.title}
          value={scope}
          onChange={(value) => {
            setScope(value);
            setGroupFilter(null);
          }}
          options={[
            { value: 'mine', label: t.mine },
            { value: 'all', label: t.all },
          ]}
        />
        <p role="status">{t.count.replace('{n}', String(shown.length))}</p>
      </div>
      <div className="guide-categories" role="group" aria-label={t.categories}>
        <button type="button" aria-pressed={!groupFilter} onClick={() => setGroupFilter(null)}>
          {t.categories} <b>{matches.length}</b>
        </button>
        {counts
          .filter(({ count }) => count > 0)
          .map(({ id, count }) => (
            <button
              key={id}
              type="button"
              aria-pressed={groupFilter === id}
              onClick={() => setGroupFilter(groupFilter === id ? null : id)}
            >
              {t.groups[id]} <b>{count}</b>
            </button>
          ))}
        {query || groupFilter ? (
          <button type="button" className="guide-clear" onClick={clearFilters}>
            {t.clear}
          </button>
        ) : null}
      </div>
    </>
  );
}

export function GuideBrowser(props: Parameters<typeof useGuideBrowserState>[0]) {
  const model = useGuideBrowserState(props);
  const { t, about, shown, roles, texts, roleNames, reachable, unused } = model;
  return (
    <div className="stack guide-explorer">
      <PageHeader
        title={t.title}
        description={t.intro}
        actions={<ButtonLink href="/nawba">{about}</ButtonLink>}
      />
      <GuideFilters {...model} />
      {shown.length === 0 ? (
        <p role="status" className="guide-empty">
          {t.none}
        </p>
      ) : null}
      {FEATURE_GROUPS.map((group) => {
        const features = shown.filter((feature) => feature.group === group);
        if (features.length === 0) return null;
        return (
          <section key={group} className="guide-group" aria-labelledby={`guide-${group}`}>
            <h2 id={`guide-${group}`}>
              {t.groups[group]} <small>{features.length}</small>
            </h2>
            <div className="guide-grid">
              {features.map(({ id, href, roles: allowed }) => {
                const { name, what, how, limit } = texts[id];
                return (
                  <article key={id} className="ui-panel guide-card">
                    <h3>{name}</h3>
                    <p>{what}</p>
                    <details className="guide-steps">
                      <summary>{t.steps}</summary>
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
                    </details>
                    <footer>
                      {allowed.length < 6 ? (
                        <p>
                          {t.reserved} : {allowed.map((role) => roleNames[role]).join(' · ')}
                        </p>
                      ) : null}
                      {href && canOpenFeature({ href, roles: allowed }, roles, reachable, unused) ? (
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
