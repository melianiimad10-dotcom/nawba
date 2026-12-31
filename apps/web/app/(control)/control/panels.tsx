import type { RoomFigures } from '@/lib/replay';
import type { ControlCopy } from './copy';
import type { Site } from './room-view';

/** Headline figures of the company or of the chosen branch. */
export function PresencePanel({
  count,
  scope,
  t,
}: {
  count: RoomFigures | null;
  scope: string;
  t: ControlCopy;
}) {
  const ratio = count?.expected ? Math.round((count.onSite / count.expected) * 100) : 0;
  return (
    <section className="ops-panel control-presence">
      <h2 className="ops-title">
        {t.presence} · <bdi>{scope}</bdi>
      </h2>
      <p className="control-main-figure">
        <strong className="ops-number">{count?.onSite ?? '—'}</strong>
        <span>{t.onSite}</span>
        {count?.expected ? <b className="ops-number">{ratio} %</b> : null}
      </p>
      <div className="control-gauge" aria-hidden="true">
        <i style={{ inlineSize: `${Math.min(ratio, 100)}%` }} />
      </div>
      <dl>
        {(['expected', 'late', 'absent'] as const).map((key) => (
          <div key={key} data-key={count?.[key] ? key : undefined}>
            <dt>{t[key]}</dt>
            <dd className="ops-number">{count?.[key] ?? '—'}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Every branch, including those without a position on the map. */
export function SiteList({
  sites,
  selected,
  onSelect,
  t,
}: {
  sites: Site[];
  selected: string | null;
  onSelect(id: string | null): void;
  t: ControlCopy;
}) {
  return (
    <section className="ops-panel control-sites">
      <h2 className="ops-title">{t.branches}</h2>
      <ul>
        {sites.map(({ branch, count, tone }) => (
          <li key={branch.id}>
            <button
              type="button"
              aria-pressed={branch.id === selected}
              onClick={() => onSelect(branch.id === selected ? null : branch.id)}
            >
              <bdi>{branch.name}</bdi>
              <span className="ops-number">
                {count ? `${count.onSite}/${count.expected}` : '—'}
              </span>
              {count ? (
                <span className="ops-status" data-tone={tone}>
                  {t.coverage[tone]}
                </span>
              ) : null}
              {branch.latitude == null ? <small>{t.noPosition}</small> : null}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
