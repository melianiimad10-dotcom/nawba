'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { OrganizationKind } from '@nawba/shared';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { Field } from '@/components/ui/field';
import { FormFeedback } from '@/components/ui/form-feedback';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel';
import type { Locale } from '@/lib/i18n/locales';
import { fill, type RollCallCopy } from './copy';
import { countPeople, NO_GROUP, unplannedIn, type Timetable } from './model';
import { send } from './use-roll-call';

const clock = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

/** People nobody expects because they have no hours, and the way to give them some. */
export function TimetablePanel({
  timetable,
  branchId,
  group,
  kind,
  locale,
  t,
  onApplied,
}: {
  timetable: Timetable;
  branchId: string;
  group: string | null;
  kind: OrganizationKind;
  locale: Locale;
  t: RollCallCopy;
  onApplied: () => Promise<void>;
}) {
  const router = useRouter();
  const { shifts } = timetable;
  const [shiftId, setShiftId] = useState(shifts[0]?.id ?? '');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ error?: string; success?: string }>({});
  // The API gives hours to one group or to the whole place.
  const target = group === NO_GROUP ? null : group;
  const count = unplannedIn(timetable, target);
  if (count === 0 && !message.success) return null;

  async function apply() {
    setPending(true);
    const answer = await send<{ assigned: number }>('/api/roll-call/timetable', 'POST', {
      branchId,
      shiftId,
      ...(target ? { departmentId: target } : {}),
    });
    if (answer) {
      const people = countPeople(answer.assigned, kind, locale);
      setMessage({ success: fill(t.timetable.done, { people }) });
      await onApplied();
      router.refresh();
    } else setMessage({ error: t.failed });
    setPending(false);
  }

  return (
    <Panel className="roll-no-print">
      {count > 0 ? (
        <PanelHeader
          title={fill(t.timetable.title, { people: countPeople(count, kind, locale) })}
          description={t.timetable.text}
        />
      ) : null}
      <PanelBody>
        {count === 0 ? null : shifts.length > 0 ? (
          <div className="roll-timetable">
            <Field id="roll-shift" label={t.timetable.shift}>
              {(props) => (
                <select
                  {...props}
                  value={shiftId}
                  onChange={(event) => setShiftId(event.target.value)}
                >
                  {shifts.map(({ id, name, startMinute, endMinute }) => (
                    <option key={id} value={id}>
                      {name} ({clock(startMinute)} – {clock(endMinute)})
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Button size="lg" loading={pending} onClick={apply}>
              {t.timetable.apply}
            </Button>
          </div>
        ) : (
          <>
            <p>{t.timetable.none}</p>
            <ButtonLink href="/shifts">{t.timetable.create}</ButtonLink>
          </>
        )}
        <FormFeedback {...message} />
      </PanelBody>
    </Panel>
  );
}
