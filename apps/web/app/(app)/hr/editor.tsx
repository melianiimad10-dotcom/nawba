import { useState, useEffect, useRef } from 'react';
import {
  recordSchema,
  workflows,
  kinds,
  type HRData,
  type HREvent,
  type HRInput,
  type Kind,
} from '@nawba/shared';
import { X, Plus } from '@/components/icons';
import { useI18n } from '@/lib/i18n/client';
import { words } from './copy';

export const fields: Record<Kind, [string, string]> = {
  hiring: ['candidate', 'position'],
  contract: ['type', 'ref'],
  onboarding: ['job', 'mentor'],
  document: ['doc', 'issuer'],
  training: ['course', 'provider'],
  review: ['goal', 'manager'],
  equipment: ['asset', 'serial'],
  exit: ['departure', 'manager'],
};
export function fresh(kind: Kind, employee: string, today: string, t: Record<string, string>): HRInput {
  const template =
    kind === 'onboarding'
      ? ['badge', 'access', 'welcome']
      : kind === 'exit'
        ? ['recover', 'revoke', 'papers']
        : [];
  return {
    kind,
    employeeId: kind === 'hiring' ? null : employee || null,
    title: '',
    detail: '',
    stage: workflows[kind][0],
    start: today,
    due: null,
    notes: '',
    archived: false,
    steps: template.map((k) => ({ text: t[k], done: false })),
  };
}
function useEditorState({
  initial,
  people,
  close,
  saved,
  today,
}: {
  initial: HRInput;
  people: HRData['people'];
  close: () => void;
  saved: (value: HRInput) => void;
  today: string;
}) {
  const { locale } = useI18n(),
    t = words(locale);
  const dialog = useRef<HTMLDialogElement>(null);
  const [r, set] = useState(initial),
    [busy, lock] = useState(false),
    [error, fail] = useState('');
  const patch = (change: Partial<HRInput>) => {
    set({ ...r, ...change });
    fail('');
  };
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  const { history, logError } = useRecordHistory(initial.id);
  async function submit(value: HRInput) {
    if (busy) return;
    const parsed = recordSchema.safeParse(value);
    if (!parsed.success) {
      fail(t.invalid);
      return;
    }
    lock(true);
    fail('');
    try {
      const res = await fetch('/api/hr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.data),
      });
      if (!res.ok) {
        fail(res.status === 409 ? t.conflict : t.error);
        return;
      }
      saved({ ...parsed.data, ...(await res.json()) });
    } catch {
      fail(t.error);
    } finally {
      lock(false);
    }
  }
  return {
    dialog,
    busy,
    close,
    submit,
    r,
    t,
    set,
    initial,
    today,
    fail,
    patch,
    people,
    logError,
    history,
    locale,
    error,
  };
}

function RecordCategory({
  t,
  r,
  set,
  initial,
  today,
  fail,
  patch,
  people,
}: ReturnType<typeof useEditorState>) {
  return (
    <>
      <label>
        {t.category}
        <select
          disabled={!!r.id}
          value={r.kind}
          onChange={(e) => {
            set(fresh(e.target.value as Kind, r.employeeId || initial.employeeId || '', today, t));
            fail('');
          }}
        >
          {kinds.map((k) => (
            <option key={k} value={k}>
              {t[k]}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t.stage}
        <select value={r.stage} onChange={(e) => patch({ stage: e.target.value })}>
          {workflows[r.kind].map((k) => (
            <option key={k} value={k}>
              {t[k]}
            </option>
          ))}
        </select>
      </label>
      {r.kind !== 'hiring' && (
        <label className="wide">
          {t.person}
          <select
            disabled={!!r.id}
            required
            value={r.employeeId ?? ''}
            onChange={(e) => patch({ employeeId: e.target.value })}
          >
            <option value="">—</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.fullName} · {p.employeeNumber}
              </option>
            ))}
          </select>
        </label>
      )}
    </>
  );
}

function RecordDetails({ t, r, patch }: ReturnType<typeof useEditorState>) {
  return (
    <>
      <label>
        {t[fields[r.kind][0]]}
        <input
          required
          minLength={2}
          maxLength={140}
          value={r.title}
          onChange={(e) => patch({ title: e.target.value })}
        />
      </label>
      <label>
        {t[fields[r.kind][1]]}
        <input
          required
          maxLength={140}
          value={r.detail}
          onChange={(e) => patch({ detail: e.target.value })}
        />
      </label>
      <label>
        {t.start}
        <input
          type="date"
          required
          min="1900-01-01"
          value={r.start}
          onChange={(e) => patch({ start: e.target.value })}
        />
      </label>
      <label>
        {t.due}
        <input
          type="date"
          min={r.start}
          value={r.due ?? ''}
          onChange={(e) => patch({ due: e.target.value || null })}
        />
      </label>
      <label className="wide">
        {t.notes}
        <textarea
          maxLength={2400}
          rows={3}
          value={r.notes}
          onChange={(e) => patch({ notes: e.target.value })}
        />
      </label>
    </>
  );
}

function RecordSteps({ t, r, patch }: ReturnType<typeof useEditorState>) {
  return (
    <>
      <div className="wide hr-list">
        <div className="hr-line">
          <strong>
            {t.steps} · {r.steps.filter((s) => s.done).length}/{r.steps.length}
          </strong>
          <button
            type="button"
            disabled={r.steps.length >= 30}
            onClick={() => patch({ steps: [...r.steps, { done: false, text: '' }] })}
          >
            <Plus size={15} />
            {t.task}
          </button>
        </div>
        {r.steps.map((s, i) => (
          <div className="hr-line" key={i}>
            <input
              aria-label={t.done + ' ' + (i + 1)}
              type="checkbox"
              checked={s.done}
              onChange={() =>
                patch({
                  steps: r.steps.map((step, j) => (i === j ? { ...step, done: !s.done } : step)),
                })
              }
            />
            <input
              required
              aria-label={t.steps + ' ' + (i + 1)}
              maxLength={150}
              value={s.text}
              onChange={(e) =>
                patch({
                  steps: r.steps.map((step, j) => (i === j ? { ...step, text: e.target.value } : step)),
                })
              }
            />
            <button
              type="button"
              aria-label={t.remove + ' ' + (i + 1)}
              onClick={() => patch({ steps: r.steps.filter((_, j) => j !== i) })}
            >
              <X size={15} />
            </button>
          </div>
        ))}
      </div>
    </>
  );
}

function EditorActions({
  r,
  t,
  logError,
  history,
  locale,
  error,
  busy,
  submit,
  close,
}: ReturnType<typeof useEditorState>) {
  return (
    <>
      {r.id && (
        <details>
          <summary>
            {t.history} · {r.revision}
          </summary>
          {logError
            ? t.error
            : (history?.map((h) => (
                <p key={h.after.revision}>
                  {new Date(h.createdAt).toLocaleString(locale)} · {h.actor?.fullName} · {t[h.after.stage]}{' '}
                  {h.after.archived ? t.archived : ''}
                </p>
              )) ?? '…')}
        </details>
      )}
      {error && (
        <p className="hr-error" role="alert">
          {error}
        </p>
      )}
      <div className="hr-actions">
        {r.id && (
          <button type="button" disabled={busy} onClick={() => void submit({ ...r, archived: !r.archived })}>
            {r.archived ? t.restore : t.archive}
          </button>
        )}
        <button type="button" disabled={busy} onClick={close}>
          {t.cancel}
        </button>
        <button className="solid" disabled={busy}>
          {busy ? '…' : t.save}
        </button>
      </div>
    </>
  );
}

export function Editor(props: Parameters<typeof useEditorState>[0]) {
  const model = useEditorState(props);
  const { dialog, busy, close, submit, r, t } = model;
  return (
    <dialog
      className="hr-dialog"
      ref={dialog}
      aria-labelledby="hr-heading"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit(r);
        }}
      >
        <div className="hr-line">
          <h2 id="hr-heading">{r.id ? t[r.kind] : t.add}</h2>
          <button type="button" aria-label={t.close} disabled={busy} onClick={close}>
            <X size={18} />
          </button>
        </div>
        <fieldset disabled={busy} className="hr-fields">
          <RecordCategory {...model} />
          <RecordDetails {...model} />
          <RecordSteps {...model} />
        </fieldset>
        <EditorActions {...model} />
      </form>
    </dialog>
  );
}

function useRecordHistory(id: HRInput['id']) {
  const [history, log] = useState<HREvent[] | null>(null);
  const [logError, setLogError] = useState(false);
  useEffect(() => {
    if (!id) return;
    const c = new AbortController();
    fetch('/api/hr/' + id + '/history', { signal: c.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then(log)
      .catch(() => {
        if (!c.signal.aborted) setLogError(true);
      });
    return () => c.abort();
  }, [id]);
  return { history, logError };
}
