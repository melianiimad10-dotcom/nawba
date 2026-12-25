import type { AlertPeriod, BranchListItem } from '@nawba/shared';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import type { AlertsCopy } from './copy';

/** An ordinary form: the choice stays in the address and works without scripts. */
export function AlertFilter({
  period,
  today,
  branches,
  branch,
  t,
}: {
  period: AlertPeriod;
  today: string;
  branches: BranchListItem[];
  branch?: string;
  t: AlertsCopy;
}) {
  return (
    <form className="alert-filter" action="/alerts" key={`${period.from}-${period.to}-${branch}`}>
      <Field id="alerts-from" label={t.from}>
        {(props) => (
          <input {...props} type="date" name="from" required max={today} defaultValue={period.from} />
        )}
      </Field>
      <Field id="alerts-to" label={t.to} hint={t.limit}>
        {(props) => (
          <input {...props} type="date" name="to" required max={today} defaultValue={period.to} />
        )}
      </Field>
      {branches.length > 1 ? (
        <Field id="alerts-branch" label={t.branch}>
          {(props) => (
            <select {...props} name="branch" defaultValue={branch ?? ''}>
              <option value="">{t.allBranches}</option>
              {branches.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          )}
        </Field>
      ) : null}
      <Button type="submit">{t.show}</Button>
    </form>
  );
}
