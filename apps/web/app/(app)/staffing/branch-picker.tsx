'use client';

import type { BranchListItem } from '@nawba/shared';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Field } from '@/components/ui/field';

/** Another branch has other people and shifts, so the page is loaded again. */
export function BranchPicker({
  branches,
  current,
  label,
}: {
  branches: BranchListItem[];
  current: string;
  label: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const open = (id: string) => start(() => router.replace(`/staffing?branch=${id}`));
  return (
    <Field id="staffing-branch" label={label} className="staffing-branch">
      {(props) => (
        <select
          {...props}
          value={current}
          disabled={pending}
          onChange={(event) => open(event.target.value)}
        >
          {branches.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}
