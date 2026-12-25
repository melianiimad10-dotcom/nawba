import type { ShownGroup } from './wall-view';

/** The same people and words as the 3D view, without movement. */
export function WallGrid({ groups, label }: { groups: ShownGroup[]; label: string }) {
  return (
    <section className="wall-grid" aria-label={label} tabIndex={0}>
      {groups.map(({ key, name, counts, people }) => (
        <section key={key} className="ops-panel">
          <h2>
            <bdi>{name}</bdi>
            <span className="ops-number" dir="ltr">
              {counts.here}/{counts.expected}
            </span>
          </h2>
          <ul>
            {people.map((person) => (
              <li key={person.id} data-state={person.state}>
                <bdi>{person.label}</bdi>
                <span>{person.detail}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}
