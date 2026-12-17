'use client';
import { useState } from 'react';
import {
  kinds,
  isClosed,
  deadline,
  type HRData,
  type HRInput,
  type HRRecord,
  type Kind,
} from '@nawba/shared';
import { PageHeader } from '@/components/ui/page-header';
import {
  Plus,
  Download,
  Printer,
  Clock3,
  ClipboardList,
  CalendarDays,
  Check,
  AlertCircle,
} from '@/components/icons';
import { useI18n } from '@/lib/i18n/client';
import { words } from './copy';
import { Editor, fresh } from './editor';
import {
  BriefcaseBusiness,
  FileSignature,
  GraduationCap,
  FolderOpen,
  Target,
  Monitor,
  UserRoundPlus,
  DoorOpen,
} from 'lucide-react';

const icons = {
  hiring: BriefcaseBusiness,
  contract: FileSignature,
  onboarding: UserRoundPlus,
  document: FolderOpen,
  training: GraduationCap,
  review: Target,
  equipment: Monitor,
  exit: DoorOpen,
};
const views = {
  all: ClipboardList,
  open: Clock3,
  soon: CalendarDays,
  late: AlertCircle,
  archived: FolderOpen,
};
type View = keyof typeof views;
function csv(rows: string[][]) {
  const cell = (v: string) =>
    '"' +
    (/^[\s\u0000-\u001f]*[+=@-]/.test(v) ? "'" : '') +
    v.replaceAll('"', '""') +
    '"';
  const blob = new Blob(
    ['\uFEFF' + rows.map((row) => row.map(cell).join(';')).join('\r\n')],
    { type: 'text/csv;charset=utf-8' },
  );
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'Nawba-RH.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
export function Workspace({
  data,
  initial,
  today,
}: {
  data: HRData;
  initial: string;
  today: string;
}) {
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
      [
        name(r),
        people.get(r.employeeId ?? '')?.employeeNumber,
        r.title,
        r.detail,
        t[r.stage],
        t[r.kind],
      ]
        .join(' ')
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const matches = (r: HRRecord, v: View) =>
    v === 'archived'
      ? r.archived
      : !r.archived &&
        (v === 'all' ||
          (v === 'open' ? !isClosed(r.stage) : deadline(r, today) === v));
  const group = scoped.filter((r) => !kind || kind === r.kind);
  const rows = group
    .filter((r) => matches(r, view))
    .sort((a, b) =>
      (a.due ?? '9999-12-31').localeCompare(b.due ?? '9999-12-31'),
    );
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
      [
        t.category,
        t.person,
        t.record,
        t.ref,
        t.stage,
        t.start,
        t.due,
        t.progress,
      ],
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
  return (
    <div className="hr-space">
      <PageHeader
        eyebrow="Nawba"
        title={t.name}
        description={t.summary}
        actions={
          <button className="solid" onClick={add}>
            <Plus size={18} />
            {t.add}
          </button>
        }
      />
      <div className="hr-metrics">
        {(Object.keys(views) as View[]).map((v) => {
          const Icon = views[v];
          return (
            <button
              key={v}
              data-view={v}
              aria-pressed={view === v}
              onClick={() => {
                reset();
                select(v);
              }}
            >
              <span>
                <Icon size={18} />
                {t[v]}
              </span>
              <strong>{group.filter((r) => matches(r, v)).length}</strong>
            </button>
          );
        })}
      </div>
      <section className="hr-panel">
        <div className="hr-categories">
          {kinds.map((k) => {
            const Icon = icons[k];
            return (
              <button
                key={k}
                aria-pressed={kind === k}
                onClick={() => {
                  reset();
                  category(kind === k ? '' : k);
                  if (k === 'hiring') person('');
                }}
              >
                <Icon size={21} />
                {t[k]}
                <b>
                  {
                    scoped.filter((r) => r.kind === k && matches(r, view))
                      .length
                  }
                </b>
              </button>
            );
          })}
        </div>
        <div className="hr-tools">
          <input
            type="search"
            aria-label={t.search}
            placeholder={t.search}
            value={q}
            onChange={(e) => {
              reset();
              search(e.target.value);
            }}
          />
          <select
            aria-label={t.person}
            value={employee}
            onChange={(e) => {
              reset();
              person(e.target.value);
              if (kind === 'hiring') category('');
            }}
          >
            <option value="">{t.everyone}</option>
            {data.people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.fullName} · {p.employeeNumber}
              </option>
            ))}
          </select>
          <button onClick={exportRows} disabled={!rows.length} title={t.export}>
            <Download size={17} />
            CSV
          </button>
          <button
            onClick={() => window.print()}
            aria-label={t.print}
            title={t.print}
          >
            <Printer size={17} />
          </button>
        </div>
        {who && (
          <div className="hr-person">
            <strong>
              {who.fullName} · {who.employeeNumber}
            </strong>
            <p>
              {[
                who.jobTitle,
                who.department?.name,
                who.branch.name,
                t.since + ' ' + date(who.startDate),
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        )}
        <div className="hr-line">
          <h2>
            {kind ? t[kind] : t[view]} · {rows.length}
          </h2>
          {(q || employee || kind || view !== 'all') && (
            <button onClick={clear}>{t.reset}</button>
          )}
        </div>
        {notice && (
          <p role="status">
            <Check size={16} /> {notice}
          </p>
        )}
        {!rows.length && (
          <div className="hr-empty">
            <FolderOpen size={38} />
            <h3>{t.empty}</h3>
            <button onClick={add}>
              <Plus size={16} />
              {t.add}
            </button>
          </div>
        )}
        {rows.map((r, i) => {
          const Icon = icons[r.kind],
            tag = deadline(r, today);
          return (
            <button
              key={r.id}
              className={
                'hr-row' + (Math.floor(i / limit) === page ? '' : ' print-only')
              }
              onClick={() => {
                notify('');
                edit(r);
              }}
            >
              <span className="hr-symbol">
                <Icon size={21} />
              </span>
              <span>
                <small>{t[r.kind]}</small>
                <strong>{r.title}</strong>
                {r.detail}
              </span>
              <span>
                {r.employeeId ? name(r) : t.candidate}
                {!!r.steps.length && (
                  <small>
                    {t.steps} · {r.steps.filter((s) => s.done).length}/
                    {r.steps.length}
                  </small>
                )}
              </span>
              <span className="hr-status">{t[r.stage]}</span>
              <span data-tag={tag}>
                <small>
                  {tag === 'soon' || tag === 'late'
                    ? t[tag]
                    : r.due
                      ? t.due
                      : t.start}
                </small>
                {date(r.due || r.start)}
              </span>
            </button>
          );
        })}
        {rows.length > limit && (
          <div className="hr-actions">
            <button disabled={!page} onClick={() => go(page - 1)}>
              {t.prev}
            </button>
            {page + 1} / {Math.ceil(rows.length / limit)}
            <button
              disabled={(page + 1) * limit >= rows.length}
              onClick={() => go(page + 1)}
            >
              {t.next}
            </button>
          </div>
        )}
      </section>
      {draft && (
        <Editor
          initial={draft}
          close={() => edit(null)}
          saved={save}
          people={data.people}
          today={today}
        />
      )}
    </div>
  );
}
