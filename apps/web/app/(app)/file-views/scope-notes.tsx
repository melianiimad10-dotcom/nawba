import { FILE_VIEW_WINDOW_MINUTES } from '@nawba/shared';
import { interpolate } from '@/lib/i18n/interpolate';
import type { FileViewsCopy } from './copy';

/** Says exactly what the register contains, and what it does not. */
export function ScopeNotes({ t }: { t: FileViewsCopy }) {
  const notes = [
    { title: t.recorded, items: t.recordedItems },
    { title: t.missing, items: t.missingItems },
  ];
  return (
    <div className="views-notes">
      {notes.map(({ title, items }) => (
        <section key={title}>
          <h2>{title}</h2>
          <ul>
            {items.map((item) => (
              <li key={item}>
                {interpolate(item, { minutes: FILE_VIEW_WINDOW_MINUTES })}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
