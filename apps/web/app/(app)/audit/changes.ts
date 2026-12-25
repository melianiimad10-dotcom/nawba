import type { AuditLogDto } from '@nawba/shared';
import type { AuditCopy } from './copy';

export interface Change {
  field: string;
  before: string | null;
  after: string | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i;

function write(value: unknown, t: AuditCopy): string {
  if (value === null || value === undefined || value === '') return t.none;
  if (typeof value === 'boolean') return value ? t.yes : t.no;
  if (typeof value === 'string') return UUID.test(value) ? `#${value.slice(0, 8)}` : value;
  if (Array.isArray(value)) return value.map((item) => write(item, t)).join(', ') || t.none;
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

/** Fields that really changed. A side that was not recorded stays null. */
export function changesOf(
  { before, after }: Pick<AuditLogDto, 'before' | 'after'>,
  t: AuditCopy,
): Change[] {
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  return [...keys]
    .filter((key) => JSON.stringify(before?.[key]) !== JSON.stringify(after?.[key]))
    .map((key) => ({
      field: t.fields[key] ?? key,
      before: before && key in before ? write(before[key], t) : null,
      after: after && key in after ? write(after[key], t) : null,
    }));
}
