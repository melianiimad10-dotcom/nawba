'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Field } from '@/components/ui/field';

export function YearPicker({
  years,
  current,
  label,
}: {
  years: number[];
  current: number;
  label: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Field id="holiday-year" label={label} className="holiday-year">
      {(props) => (
        <select
          {...props}
          value={current}
          disabled={pending}
          onChange={(event) => {
            const { value } = event.target;
            start(() => router.replace(`/holidays?year=${value}`));
          }}
        >
          {years.map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}
