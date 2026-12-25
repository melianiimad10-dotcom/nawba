'use client';

import type { RotaPreviewDto, RotaRequest, ShiftDto } from '@nawba/shared';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { Field } from '@/components/ui/field';
import { FormFeedback } from '@/components/ui/form-feedback';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel';
import type { Locale } from '@/lib/i18n/types';
import { fill, type FairnessCopy } from './copy';
import { RotaResult } from './rota-result';

const CONFLICT = 409;
const clock = (minute: number) =>
  [Math.floor(minute / 60), minute % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');

/** Proposal first, then an explicit decision. The server checks both again. */
export function RotaPlanner({
  branchId,
  shifts,
  firstDay,
  locale,
  t,
}: {
  branchId: string;
  shifts: ShiftDto[];
  firstDay: string;
  locale: Locale;
  t: FairnessCopy;
}) {
  const router = useRouter();
  const [from, setFrom] = useState(firstDay);
  const [weeks, setWeeks] = useState(4);
  const [staff, setStaff] = useState<Record<string, number>>({});
  const [shown, setShown] = useState<{
    request: RotaRequest;
    preview: RotaPreviewDto;
  } | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  /** A plan is only valid for the values it was made from. */
  function change(update: () => void) {
    update();
    setShown(null);
    setSuccess(null);
  }

  async function post<T>(action: 'preview' | 'apply', body: object): Promise<T | null> {
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch(`/api/shifts/rota/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (response.ok) return (await response.json()) as T;
      setError(
        response.status === CONFLICT
          ? t.changed
          : response.status < 500
            ? t.invalid
            : t.failed,
      );
    } catch {
      setError(t.failed);
    } finally {
      setPending(false);
    }
    return null;
  }

  async function propose(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const request: RotaRequest = {
      branchId,
      from,
      weeks,
      needs: shifts
        .map(({ id }) => ({ shiftId: id, staff: staff[id] ?? 0 }))
        .filter((need) => need.staff > 0),
    };
    setShown(null);
    const preview = await post<RotaPreviewDto>('preview', request);
    if (preview) setShown({ request, preview });
  }

  async function apply() {
    if (pending || !shown) return;
    const result = await post<{ created: number }>('apply', {
      ...shown.request,
      digest: shown.preview.digest,
    });
    if (!result) return;
    setShown(null);
    setSuccess(fill(t.applied, { n: result.created }));
    router.refresh();
  }

  const places = shifts.reduce((sum, { id }) => sum + (staff[id] ?? 0), 0);
  return (
    <Panel>
      <PanelHeader title={t.plan} description={t.planHint} />
      <PanelBody>
        {shifts.length === 0 ? (
          <div className="rota-empty">
            <p>{t.noShifts}</p>
            <ButtonLink href="/shifts">{t.create}</ButtonLink>
          </div>
        ) : (
          <form className="rota-form" onSubmit={propose}>
            <Field id="rota-from" label={t.from}>
              {(props) => (
                <input
                  {...props}
                  type="date"
                  required
                  value={from}
                  onChange={(event) => change(() => setFrom(event.target.value))}
                />
              )}
            </Field>
            <Field id="rota-weeks" label={t.weeks}>
              {(props) => (
                <input
                  {...props}
                  type="number"
                  min={1}
                  max={8}
                  required
                  value={weeks}
                  onChange={(event) => change(() => setWeeks(Number(event.target.value)))}
                />
              )}
            </Field>
            {shifts.map((shift) => (
              <Field
                key={shift.id}
                id={`rota-${shift.id}`}
                label={
                  <>
                    {shift.name}{' '}
                    <bdi>
                      {clock(shift.startMinute)}–{clock(shift.endMinute)}
                    </bdi>
                  </>
                }
                hint={t.staff}
              >
                {(props) => (
                  <input
                    {...props}
                    type="number"
                    min={0}
                    max={50}
                    value={staff[shift.id] ?? 0}
                    onChange={(event) =>
                      change(() =>
                        setStaff({ ...staff, [shift.id]: Number(event.target.value) }),
                      )
                    }
                  />
                )}
              </Field>
            ))}
            <Button type="submit" variant="primary" loading={pending} disabled={places === 0}>
              {t.compute}
            </Button>
          </form>
        )}
        <FormFeedback error={error} success={success} />
        {shown ? (
          <RotaResult
            preview={shown.preview}
            shifts={shifts}
            pending={pending}
            onApply={apply}
            locale={locale}
            t={t}
          />
        ) : null}
      </PanelBody>
    </Panel>
  );
}
