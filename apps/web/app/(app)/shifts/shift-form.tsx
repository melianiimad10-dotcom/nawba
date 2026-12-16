'use client';

import { useState } from 'react';
import type { BranchListItem } from '@nawba/shared';
import { EmptyState } from '@/components/ui/empty-state';
import { SubmitActions } from '@/components/ui/submit-actions';
import { useJsonForm } from '@/lib/use-json-form';
import { useI18n } from '@/lib/i18n/client';
import type { Messages } from '@/lib/i18n/types';
import { ShiftCoreFields, ShiftScheduleFields } from './shift-form-fields';

function toMinutes(value: string): number {
  const [hours, minutes] = value.split(':').map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
}

/** Draft state for the shift creation form. */
function useShiftDraft(branches: BranchListItem[]) {
  const [branchId, setBranchId] = useState(branches[0]?.id ?? '');
  const [name, setName] = useState('');
  const [start, setStart] = useState('08:00');
  const [end, setEnd] = useState('17:00');
  const [breakMinutes, setBreakMinutes] = useState(60);
  const [graceMinutes, setGraceMinutes] = useState(10);
  const [workingDays, setWorkingDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [overtimeEligible, setOvertimeEligible] = useState(true);
  const [effectiveFrom, setEffectiveFrom] = useState(new Date().toISOString().slice(0, 10));
  const [effectiveTo, setEffectiveTo] = useState('');

  function toggleDay(day: number) {
    setWorkingDays((current) =>
      current.includes(day)
        ? current.filter((value) => value !== day)
        : [...current, day].sort((a, b) => a - b),
    );
  }

  return {
    branchId,
    setBranchId,
    name,
    setName,
    start,
    setStart,
    end,
    setEnd,
    breakMinutes,
    setBreakMinutes,
    graceMinutes,
    setGraceMinutes,
    workingDays,
    toggleDay,
    overtimeEligible,
    setOvertimeEligible,
    effectiveFrom,
    setEffectiveFrom,
    effectiveTo,
    setEffectiveTo,
  };
}

/** Submit state and API handler for shift creation. */
function useCreateShiftSubmit(draft: ReturnType<typeof useShiftDraft>, messages: Messages) {
  const t = messages.shifts;
  return useJsonForm({
    path: '/api/shifts',
    method: 'POST',
    payload: () => ({
      branchId: draft.branchId,
      name: draft.name,
      startMinute: toMinutes(draft.start),
      endMinute: toMinutes(draft.end),
      breakMinutes: draft.breakMinutes,
      graceMinutes: draft.graceMinutes,
      workingDays: draft.workingDays,
      overtimeEligible: draft.overtimeEligible,
      effectiveFrom: draft.effectiveFrom,
      ...(draft.effectiveTo ? { effectiveTo: draft.effectiveTo } : {}),
    }),
    failure: t.createError,
    network: t.createError,
    confirmation: t.created,
    reset: () => draft.setName(''),
  });
}

/** Form for creating a branch shift schedule and working-day rules. */
export function ShiftForm({ branches }: { branches: BranchListItem[] }) {
  const { messages } = useI18n();
  const t = messages.shifts;
  const draft = useShiftDraft(branches);
  const submit = useCreateShiftSubmit(draft, messages);

  if (branches.length === 0) {
    return <EmptyState title={t.noBranches} hint={t.noBranchesHint} />;
  }

  return (
    <form className="form form-grid" onSubmit={submit.onSubmit}>
      <ShiftCoreFields
        branches={branches}
        branchId={draft.branchId}
        setBranchId={draft.setBranchId}
        name={draft.name}
        setName={draft.setName}
        start={draft.start}
        setStart={draft.setStart}
        end={draft.end}
        setEnd={draft.setEnd}
        breakMinutes={draft.breakMinutes}
        setBreakMinutes={draft.setBreakMinutes}
        graceMinutes={draft.graceMinutes}
        setGraceMinutes={draft.setGraceMinutes}
        pending={submit.pending}
        t={t}
      />
      <ShiftScheduleFields
        workingDays={draft.workingDays}
        onToggleDay={draft.toggleDay}
        overtimeEligible={draft.overtimeEligible}
        setOvertimeEligible={draft.setOvertimeEligible}
        effectiveFrom={draft.effectiveFrom}
        setEffectiveFrom={draft.setEffectiveFrom}
        effectiveTo={draft.effectiveTo}
        setEffectiveTo={draft.setEffectiveTo}
        pending={submit.pending}
        t={t}
      />
      <SubmitActions
        size="md"
        submit={submit}
        saving={t.saving}
        label={t.save}
        disabled={!draft.branchId || !draft.name}
      />
    </form>
  );
}
