'use client';

import type { BranchListItem } from '@nawba/shared';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Field } from '@/components/ui/field';
import type { FairnessCopy } from './copy';

export function BranchPicker({
  branches,
  current,
  t,
}: {
  branches: BranchListItem[];
  current: string;
  t: FairnessCopy;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Field id="fairness-branch" label={t.branch} className="fairness-branch">
      {(props) => (
        <select
          {...props}
          value={current}
          disabled={pending}
          onChange={(event) => {
            const { value } = event.target;
            start(() => router.replace(`/fairness?branch=${value}`));
          }}
        >
          {branches.map((branch) => (
            <option key={branch.id} value={branch.id}>
              {branch.name}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}
