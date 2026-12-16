'use client';

import { BranchOptions } from '@/components/ui/branch-options';
import type { BranchListItem } from '@nawba/shared';
import { Field } from '@/components/ui/field';
import type { Messages } from '@/lib/i18n/types';

type ShiftCoreFieldsProps = {
  branches: BranchListItem[];
  branchId: string;
  setBranchId: (v: string) => void;
  name: string;
  setName: (v: string) => void;
  start: string;
  setStart: (v: string) => void;
  end: string;
  setEnd: (v: string) => void;
  breakMinutes: number;
  setBreakMinutes: (v: number) => void;
  graceMinutes: number;
  setGraceMinutes: (v: number) => void;
  pending: boolean;
  t: Messages['shifts'];
};

type ShiftScheduleFieldsProps = {
  workingDays: number[];
  onToggleDay: (day: number) => void;
  overtimeEligible: boolean;
  setOvertimeEligible: (v: boolean) => void;
  effectiveFrom: string;
  setEffectiveFrom: (v: string) => void;
  effectiveTo: string;
  setEffectiveTo: (v: string) => void;
  pending: boolean;
  t: Messages['shifts'];
};

/** Branch selector and shift name input. */
function ShiftBranchNameFields({
  branches,
  branchId,
  setBranchId,
  name,
  setName,
  pending,
  t,
}: Pick<
  ShiftCoreFieldsProps,
  'branches' | 'branchId' | 'setBranchId' | 'name' | 'setName' | 'pending' | 't'
>) {
  return (
    <>
      <Field id="shift-branch" label={t.branch}>
        {(props) => (
          <select
            {...props}
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            disabled={pending}
          >
            <BranchOptions branches={branches} />
          </select>
        )}
      </Field>
      <Field id="shift-name" label={t.name}>
        {(props) => (
          <input
            {...props}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            required
            disabled={pending}
          />
        )}
      </Field>
    </>
  );
}

/** Time, break, and grace-minute inputs. */
function ShiftTimeFields({
  start,
  setStart,
  end,
  setEnd,
  breakMinutes,
  setBreakMinutes,
  graceMinutes,
  setGraceMinutes,
  pending,
  t,
}: Pick<
  ShiftCoreFieldsProps,
  | 'start'
  | 'setStart'
  | 'end'
  | 'setEnd'
  | 'breakMinutes'
  | 'setBreakMinutes'
  | 'graceMinutes'
  | 'setGraceMinutes'
  | 'pending'
  | 't'
>) {
  return (
    <>
      <Field id="shift-start" label={t.startTime}>
        {(props) => (
          <input
            {...props}
            type="time"
            value={start}
            onChange={(e) => setStart(e.target.value)}
            required
            disabled={pending}
          />
        )}
      </Field>
      <Field id="shift-end" label={t.endTime}>
        {(props) => (
          <input
            {...props}
            type="time"
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            required
            disabled={pending}
          />
        )}
      </Field>
      <Field id="shift-break" label={t.breakMinutes}>
        {(props) => (
          <input
            {...props}
            type="number"
            min={0}
            max={240}
            value={breakMinutes}
            onChange={(e) => setBreakMinutes(Number(e.target.value))}
            disabled={pending}
          />
        )}
      </Field>
      <Field id="shift-grace" label={t.graceMinutes}>
        {(props) => (
          <input
            {...props}
            type="number"
            min={0}
            max={120}
            value={graceMinutes}
            onChange={(e) => setGraceMinutes(Number(e.target.value))}
            disabled={pending}
          />
        )}
      </Field>
    </>
  );
}

/** Branch, name, time, break, and grace input fields for creating a shift. */
export function ShiftCoreFields(props: ShiftCoreFieldsProps) {
  return (
    <>
      <ShiftBranchNameFields {...props} />
      <ShiftTimeFields {...props} />
    </>
  );
}

/** Working days, overtime eligibility, and effective date inputs for shift creation. */
export function ShiftScheduleFields({
  workingDays,
  onToggleDay,
  overtimeEligible,
  setOvertimeEligible,
  effectiveFrom,
  setEffectiveFrom,
  effectiveTo,
  setEffectiveTo,
  pending,
  t,
}: ShiftScheduleFieldsProps) {
  return (
    <>
      <div className="field">
        <span>{t.workingDays}</span>
        <div className="role-grid">
          {t.dayLabels.map((label, index) => {
            const day = index + 1;
            return (
              <label key={day}>
                <input
                  type="checkbox"
                  checked={workingDays.includes(day)}
                  onChange={() => onToggleDay(day)}
                  disabled={pending}
                />
                {label}
              </label>
            );
          })}
        </div>
      </div>
      <label className="field">
        <span>{t.overtimeEligible}</span>
        <input
          type="checkbox"
          checked={overtimeEligible}
          onChange={(e) => setOvertimeEligible(e.target.checked)}
          disabled={pending}
        />
      </label>
      <Field id="shift-from" label={t.effectiveFrom}>
        {(props) => (
          <input
            {...props}
            type="date"
            value={effectiveFrom}
            onChange={(e) => setEffectiveFrom(e.target.value)}
            required
            disabled={pending}
          />
        )}
      </Field>
      <Field id="shift-to" label={t.effectiveTo}>
        {(props) => (
          <input
            {...props}
            type="date"
            value={effectiveTo}
            onChange={(e) => setEffectiveTo(e.target.value)}
            disabled={pending}
          />
        )}
      </Field>
    </>
  );
}
