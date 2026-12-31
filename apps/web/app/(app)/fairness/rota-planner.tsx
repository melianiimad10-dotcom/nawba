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
import { isApplied } from './rota-response';
import { coversRequest } from './rota-coverage';
import { hasConsistentPeople } from './rota-people';
import { RotaResult } from './rota-result';

const CONFLICT = 409;
const clock = (minute: number) =>
  [Math.floor(minute / 60), minute % 60].map((part) => String(part).padStart(2, '0')).join(':');

/** Proposal first, then an explicit decision. The server checks both again. */
function useRotaPlannerState({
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
  const [pending, setPending] = useState<'preview' | 'apply' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  /** A plan is only valid for the values it was made from. */
  function change(update: () => void) {
    update();
    setError(null);
    setShown(null);
    setSuccess(null);
  }

  async function post(action: 'preview' | 'apply', body: object): Promise<unknown> {
    setPending(action);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch(`/api/shifts/rota/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (response.ok) return await response.json();
      if (response.status === CONFLICT) setError(t.changed);
      else if (response.status === 401 || response.status === 403) setError(t.access);
      else if (response.status === 400 || response.status === 422) setError(t.invalid);
      else setError(action === 'apply' ? t.unconfirmed : t.failed);
    } catch {
      setError(action === 'apply' ? t.unconfirmed : t.failed);
    } finally {
      setPending(null);
    }
    return undefined;
  }

  return {
    pending,
    branchId,
    from,
    weeks,
    shifts,
    staff,
    setShown,
    post,
    setError,
    t,
    shown,
    setSuccess,
    router,
    change,
    setFrom,
    setWeeks,
    setStaff,
    error,
    success,
    locale,
  };
}

function RotaDates({
  t,
  pending,
  from,
  change,
  setFrom,
  weeks,
  setWeeks,
}: ReturnType<typeof useRotaPlannerState>) {
  return (
    <>
      <Field id="rota-from" label={t.from}>
        {(props) => (
          <input
            disabled={pending !== null}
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
            disabled={pending !== null}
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
    </>
  );
}

function StaffingFields({
  shifts,
  t,
  pending,
  staff,
  change,
  setStaff,
}: ReturnType<typeof useRotaPlannerState>) {
  return (
    <>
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
              disabled={pending !== null}
              {...props}
              type="number"
              min={0}
              max={50}
              value={staff[shift.id] ?? 0}
              onChange={(event) =>
                change(() => setStaff({ ...staff, [shift.id]: Number(event.target.value) }))
              }
            />
          )}
        </Field>
      ))}
    </>
  );
}

export function RotaPlanner(props: Parameters<typeof useRotaPlannerState>[0]) {
  const model = useRotaPlannerState(props);
  const { pending, shifts, staff, t, shown, error, success, locale } = model;
  const selected = shifts.filter(({ id }) => (staff[id] ?? 0) > 0);
  const places = shifts.reduce((sum, { id }) => sum + (staff[id] ?? 0), 0);
  const overLimit = places > 100 || selected.length > 10;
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
          <form className="rota-form" onSubmit={(event) => propose(model, event, overLimit || !places)}>
            <RotaDates {...model} />
            <StaffingFields {...model} />
            <Button
              type="submit"
              variant="primary"
              loading={pending === 'preview'}
              disabled={pending !== null || places === 0 || overLimit}
            >
              {t.compute}
            </Button>
          </form>
        )}
        <FormFeedback error={overLimit ? t.limits : error} success={success} />
        {shown ? (
          <RotaResult
            preview={shown.preview}
            shifts={shifts}
            pending={pending !== null}
            onApply={() => applyRota(model)}
            locale={locale}
            t={t}
          />
        ) : null}
      </PanelBody>
    </Panel>
  );
}

async function applyRota({
  pending,
  shown,
  post,
  setShown,
  setError,
  t,
  setSuccess,
  router,
}: ReturnType<typeof useRotaPlannerState>) {
  if (pending || !shown) return;
  const result = await post('apply', {
    ...shown.request,
    digest: shown.preview.digest,
  });
  setShown(null);
  if (result === undefined) return;
  const expected = shown.preview.plan.weeks.reduce((total, week) => total + week.assignments.length, 0);
  if (!isApplied(result) || result.created !== expected) {
    setError(t.unconfirmed);
    return;
  }
  setSuccess(fill(t.applied, { n: result.created }));
  router.refresh();
}

async function propose(
  model: ReturnType<typeof useRotaPlannerState>,
  event: FormEvent<HTMLFormElement>,
  blocked: boolean,
) {
  const { pending, branchId, from, weeks, shifts, staff, setShown, post, setError, t } = model;
  event.preventDefault();
  if (pending || blocked) return;
  const request: RotaRequest = {
    branchId,
    from,
    weeks,
    needs: shifts.map(({ id }) => ({ shiftId: id, staff: staff[id] ?? 0 })).filter((need) => need.staff > 0),
  };
  setShown(null);
  const preview = await post('preview', request);
  if (preview === undefined) return;
  if (
    !hasConsistentPeople(preview) ||
    !coversRequest(preview.plan, request) ||
    !/^[0-9a-f]{64}$/.test(preview.digest)
  ) {
    setError(t.unreadable);
    return;
  }
  setShown({ request, preview });
}
