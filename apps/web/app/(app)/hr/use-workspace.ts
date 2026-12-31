import { useState } from 'react';
import { isClosed, deadline, type HRData, type HRInput, type HRRecord, type Kind } from '@nawba/shared';
import { useI18n } from '@/lib/i18n/client';
import { words } from './copy';
import { fresh } from './editor';
export type View = 'all' | 'open' | 'soon' | 'late' | 'archived';
function csv(rows: string[][]) {
  const cell = (v: string) =>
    '"' + (/^[\s\u0000-\u001f]*[+=@-]/.test(v) ? "'" : '') + v.replaceAll('"', '""') + '"';
  const blob = new Blob(['\uFEFF' + rows.map((row) => row.map(cell).join(';')).join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'Nawba-RH.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
function useRecordFilters({ data, initial, today }: { data: HRData; initial: string; today: string }) {
  const { locale } = useI18n(),
    t = words(locale);
  const [records, update] = useState(data.records),
    [employee, person] = useState(initial),
    [kind, category] = useState<Kind | ''>(''),
    [view, select] = useState<View>('all'),
    [q, search] = useState(''),
    [page, go] = useState(0),
    [draft, edit] = useState<HRInput | null>(null),
    [notice, notify] = useState('');
  const people = new Map(data.people.map((p) => [p.id, p]));
  const who = people.get(employee);
  const name = (r: HRRecord) => people.get(r.employeeId ?? '')?.fullName ?? '—';
  const date = (s: string) =>
    new Date(s.slice(0, 10) + 'T00:00:00Z').toLocaleDateString(locale, {
      timeZone: 'UTC',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  const scoped = records.filter(
    (r) =>
      (!employee || employee === r.employeeId) &&
      [name(r), people.get(r.employeeId ?? '')?.employeeNumber, r.title, r.detail, t[r.stage], t[r.kind]]
        .join(' ')
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const matches = (r: HRRecord, v: View) =>
    v === 'archived'
      ? r.archived
      : !r.archived && (v === 'all' || (v === 'open' ? !isClosed(r.stage) : deadline(r, today) === v));
  const group = scoped.filter((r) => !kind || kind === r.kind);
  const rows = group
    .filter((r) => matches(r, view))
    .sort((a, b) => (a.due ?? '9999-12-31').localeCompare(b.due ?? '9999-12-31'));
  return {
    go,
    notify,
    category,
    person,
    select,
    search,
    edit,
    kind,
    employee,
    today,
    t,
    update,
    records,
    rows,
    name,
    view,
    group,
    matches,
    scoped,
    q,
    data,
    who,
    date,
    notice,
    page,
    draft,
  };
}

export function useWorkspaceState(props: Parameters<typeof useRecordFilters>[0]) {
  const filters = useRecordFilters(props);
  const {
    go,
    notify,
    category,
    person,
    select,
    search,
    edit,
    kind,
    employee,
    today,
    t,
    update,
    records,
    rows,
    name,
  } = filters;
  const limit = 12;
  const reset = () => {
    go(0);
    notify('');
  };
  const clear = () => {
    reset();
    category('');
    person('');
    select('all');
    search('');
  };
  const add = () => {
    notify('');
    edit(fresh(kind || (employee ? 'contract' : 'hiring'), employee, today, t));
  };
  const save = (value: HRInput) => {
    const row = value as HRRecord;
    update([row, ...records.filter((r) => r.id !== row.id)]);
    edit(null);
    reset();
    select(row.archived ? 'archived' : 'all');
    category(row.kind);
    if (employee !== row.employeeId) person('');
    search('');
    notify(t.saved + ' · ' + row.title);
  };
  const exportRows = () =>
    csv([
      [t.category, t.person, t.record, t.ref, t.stage, t.start, t.due, t.progress],
      ...rows.map((r) => [
        t[r.kind],
        name(r),
        r.title,
        r.detail,
        t[r.stage],
        r.start,
        r.due ?? '',
        r.steps.filter((s) => s.done).length + '/' + r.steps.length,
      ]),
    ]);
  return { ...filters, add, reset, exportRows, clear, limit, save };
}
