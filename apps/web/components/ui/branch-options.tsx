import type { BranchListItem } from '@nawba/shared';

/** The parent select owns its current value and any empty or all-branches option. */
export function BranchOptions({
  branches,
}: {
  branches: readonly Pick<BranchListItem, 'id' | 'name'>[];
}) {
  return branches.map(({ id, name }) => (
    <option key={id} value={id}>
      {name}
    </option>
  ));
}
