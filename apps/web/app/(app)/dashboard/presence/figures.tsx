import { interpolate } from '@/lib/i18n/interpolate';
import type { Locale } from '@/lib/i18n/locales';
import { presenceCopy } from './copy';
import type { Figures } from './model';

interface Figure {
  key: 'onSite' | 'expected' | 'late' | 'absent' | 'peakOnSite' | 'peakPlanned';
  value: number;
  tone?: 'warn' | 'bad';
  notes: string[];
}

/** Four figures: the present instant, or the whole day once it is over. */
export function PresenceFigures({
  figures,
  past,
  locale,
}: {
  figures: Figures;
  past: boolean;
  locale: Locale;
}) {
  const t = presenceCopy[locale];
  const { late, absent, lateMinutes, paused, overrun } = figures;
  const note = (count: number, text: string) =>
    count > 0 ? [interpolate(text, { count, minutes: count })] : [];
  const people: Figure[] = past
    ? [
        { key: 'peakOnSite', value: figures.peakOnSite, notes: [] },
        { key: 'peakPlanned', value: figures.peakPlanned, notes: [] },
      ]
    : [
        {
          key: 'onSite',
          value: figures.onSite,
          notes: [...note(paused, t.notes.paused), ...note(overrun, t.notes.overrun)],
        },
        { key: 'expected', value: figures.expected, notes: [] },
      ];
  const all: Figure[] = [
    ...people,
    {
      key: 'late',
      value: late,
      tone: late > 0 ? 'warn' : undefined,
      notes: note(lateMinutes, t.notes.lateTotal),
    },
    {
      key: 'absent',
      value: absent,
      tone: absent > 0 ? 'bad' : undefined,
      notes: absent > 0 ? [t.notes.afterGrace] : [],
    },
  ];
  return (
    <dl className="presence-figures">
      {all.map(({ key, value, tone, notes }) => (
        <div key={key} data-tone={tone}>
          <dt>{t.figures[key]}</dt>
          <dd>
            <strong className="ops-number">{value}</strong>
            {notes.map((text) => (
              <span key={text}>{text}</span>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  );
}
