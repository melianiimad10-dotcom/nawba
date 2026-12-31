import type { RotaPreviewDto } from '@nawba/shared';
import { isPreview } from './rota-response';

/**
 * People checks for a rota proposal. A well-formed body can still name an
 * employee the table cannot show (empty cell) while the proposal stays
 * applicable; such a proposal must be refused.
 */

/** Collects the ids into a set; null when one is empty or repeated. */
function uniqueIds(ids: readonly string[]): Set<string> | null {
  const seen = new Set<string>();
  for (const id of ids) {
    if (id.trim().length === 0 || seen.has(id)) return null;
    seen.add(id);
  }
  return seen;
}

/**
 * True when every person in the proposal is known exactly where expected:
 * - employee and excluded ids are non-empty, unique, and the two lists are disjoint;
 * - plan.totals lists each included employee exactly once, and nobody else;
 * - each assignment names an included employee, at most once per week.
 * Employees without assignments, the same person in different weeks and an
 * empty team are allowed.
 */
export function hasConsistentPeople(preview: unknown): preview is RotaPreviewDto {
  if (!isPreview(preview)) return false;

  const included = uniqueIds(preview.employees.map(({ id }) => id));
  const excluded = uniqueIds(preview.excluded.map(({ id }) => id));
  if (!included || !excluded) return false;
  for (const id of excluded) if (included.has(id)) return false;

  const totals = uniqueIds(preview.plan.totals.map(({ employeeId }) => employeeId));
  if (!totals || totals.size !== included.size) return false;
  for (const id of totals) if (!included.has(id)) return false;

  return preview.plan.weeks.every((week) => {
    const seen = new Set<string>();
    return week.assignments.every(({ employeeId }) => {
      if (!included.has(employeeId) || seen.has(employeeId)) return false;
      seen.add(employeeId);
      return true;
    });
  });
}
