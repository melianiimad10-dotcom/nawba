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
import { timetableTarget } from './timetable-target';
import { countPeople, type Timetable } from './model';
import { send } from './use-roll-call';

const clock = (minute: number) =>
  `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;

/** People nobody expects because they have no hours, and the way to give them some. */
export function TimetablePanel({
  timetable,
  branchId,
  group,
  groupName,
  pending,
  setPending,
  kind,
  locale,
  t,
  onApplied,
}: {
  timetable: Timetable;
  branchId: string;
  group: string | null;
  groupName: string | null;
  pending: boolean;
  setPending: (value: boolean) => void;
  kind: OrganizationKind;
  locale: Locale;
  t: RollCallCopy;
  onApplied: () => Promise<void>;
}) {
  const router = useRouter();
  const { shifts } = timetable;
  const [shiftId, setShiftId] = useState(shifts[0]?.id ?? '');
  const [review, setReview] = useState<string | null>(null);
  const [message, setMessage] = useState<{ error?: string; success?: string }>({});
  const { count, assignment } = timetableTarget(timetable, group);
  const shift = shifts.find((item) => item.id === shiftId) ?? shifts[0];
  const scope = group === null ? t.timetable.whole : groupName;
  const snapshot = JSON.stringify([branchId, group, scope, shift, count]);
  const reviewing = review === snapshot;
  if (count === 0 && !message.success) return null;

  async function apply() {
    if (!assignment || !shift || !scope || pending || !reviewing) return;
    setPending(true);
    try {
      const answer = await send<{ assigned: number }>('/api/roll-call/timetable', 'POST', {
        branchId,
        shiftId: shift.id,
        ...assignment,
      });
      if (!answer || !Number.isSafeInteger(answer.assigned) || answer.assigned < 0) {
        setMessage({ error: t.failed });
        return;
      }
      const people = countPeople(answer.assigned, kind, locale);
      setMessage({ success: fill(t.timetable.done, { people }) });
      await onApplied();
      router.refresh();
    } finally {
      setPending(false);
      setReview(null);
    }
  }

  return (
    <Panel className="roll-no-print">
      {count > 0 && !message.success ? (
        <PanelHeader
          title={fill(t.timetable.title, { people: countPeople(count, kind, locale) })}
          description={t.timetable.text}
        />
      ) : null}
      <PanelBody>
        {count === 0 || message.success ? null : !assignment || !scope ? (
          <p>{t.timetable.blocked}</p>
        ) : shift ? (
          <div className="roll-timetable">
            <Field id="roll-shift" label={t.timetable.shift}>
              {(props) => (
                <select
                  {...props}
                  disabled={pending || reviewing}
                  value={shift.id}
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
            {reviewing ? (
              <div className="roll-confirm" role="group" aria-label={t.timetable.review}>
                <p>
                  <strong>
                    <bdi>{scope}</bdi>
                  </strong>{' '}
                  · {countPeople(count, kind, locale)}
                </p>
                <p>
                  {t.timetable.apply} · <bdi>{shift.name}</bdi>{' '}
                  <bdi dir="ltr">
                    {clock(shift.startMinute)} – {clock(shift.endMinute)}
                  </bdi>
                </p>
                <div className="roll-actions">
                  <Button size="lg" autoFocus disabled={pending} onClick={() => setReview(null)}>
                    {t.undo}
                  </Button>
                  <Button size="lg" variant="primary" loading={pending} onClick={apply}>
                    {t.confirm}
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                size="lg"
                disabled={pending}
                onClick={() => {
                  setMessage({});
                  setReview(snapshot);
                }}
              >
                {t.timetable.review}
              </Button>
            )}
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
