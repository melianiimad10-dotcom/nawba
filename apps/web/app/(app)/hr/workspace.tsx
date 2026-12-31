'use client';
import { useWorkspaceState, type View } from './use-workspace';
import { kinds, deadline } from '@nawba/shared';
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
import { Editor } from './editor';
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

function RecordSummary({
  t,
  add,
  view,
  reset,
  select,
  group,
  matches,
}: ReturnType<typeof useWorkspaceState>) {
  return (
    <>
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
    </>
  );
}

function RecordCategories({
  kind,
  reset,
  category,
  person,
  t,
  scoped,
  matches,
  view,
}: ReturnType<typeof useWorkspaceState>) {
  return (
    <>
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
              <b>{scoped.filter((r) => r.kind === k && matches(r, view)).length}</b>
            </button>
          );
        })}
      </div>
    </>
  );
}

function RecordFilters({
  t,
  q,
  reset,
  search,
  select,
  employee,
  person,
  kind,
  category,
  data,
  exportRows,
  rows,
  who,
  date,
}: ReturnType<typeof useWorkspaceState>) {
  return (
    <>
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
        <button onClick={() => window.print()} aria-label={t.print} title={t.print}>
          <Printer size={17} />
        </button>
      </div>
      {who && (
        <div className="hr-person">
          <strong>
            {who.fullName} · {who.employeeNumber}
          </strong>
          <p>
            {[who.jobTitle, who.department?.name, who.branch.name, t.since + ' ' + date(who.startDate)]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
      )}
    </>
  );
}

function RecordCount({
  kind,
  t,
  view,
  rows,
  q,
  employee,
  clear,
  notice,
  add,
}: ReturnType<typeof useWorkspaceState>) {
  return (
    <>
      <div className="hr-line">
        <h2>
          {kind ? t[kind] : t[view]} · {rows.length}
        </h2>
        {(q || employee || kind || view !== 'all') && <button onClick={clear}>{t.reset}</button>}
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
    </>
  );
}

function RecordRows({
  rows,
  today,
  limit,
  page,
  notify,
  edit,
  t,
  name,
  date,
  go,
}: ReturnType<typeof useWorkspaceState>) {
  return (
    <>
      {rows.map((r, i) => {
        const Icon = icons[r.kind],
          tag = deadline(r, today);
        return (
          <button
            key={r.id}
            className={'hr-row' + (Math.floor(i / limit) === page ? '' : ' print-only')}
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
                  {t.steps} · {r.steps.filter((s) => s.done).length}/{r.steps.length}
                </small>
              )}
            </span>
            <span className="hr-status">{t[r.stage]}</span>
            <span data-tag={tag}>
              <small>{tag === 'soon' || tag === 'late' ? t[tag] : r.due ? t.due : t.start}</small>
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
          <button disabled={(page + 1) * limit >= rows.length} onClick={() => go(page + 1)}>
            {t.next}
          </button>
        </div>
      )}
    </>
  );
}

export function Workspace(props: Parameters<typeof useWorkspaceState>[0]) {
  const model = useWorkspaceState(props);
  const { draft, edit, save, data, today } = model;
  return (
    <div className="hr-space">
      <RecordSummary {...model} />
      <section className="hr-panel">
        <RecordCategories {...model} />
        <RecordFilters {...model} />
        <RecordCount {...model} />
        <RecordRows {...model} />
      </section>
      {draft && (
        <Editor initial={draft} close={() => edit(null)} saved={save} people={data.people} today={today} />
      )}
    </div>
  );
}
