'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { codesOf, EXAMPLE, situationOf } from '@/lib/discover/notebook';
import { parseTime } from '@/lib/discover/time';
import type { DiscoverCopy } from './copy';

const FIRST_CODES = codesOf(EXAMPLE);
/** Kept on the phone before anybody cheats. */
const KEPT = FIRST_CODES[FIRST_CODES.length - 1];
/** The change offered in one click, so nobody has to type a time. */
const TRY = { name: 'Sara', time: '08:20' } as const;
const FIRST_DRAFTS: readonly string[] = EXAMPLE.map(({ time }) => time);
const NO_ERRORS: ReadonlySet<number> = new Set();

function useNotebookState({ t }: { t: DiscoverCopy }) {
  const [lines, setLines] = useState(EXAMPLE);
  const [codes, setCodes] = useState(FIRST_CODES);
  /** What each field shows. A time reaches the notebook only once it can be read. */
  const [drafts, setDrafts] = useState(FIRST_DRAFTS);
  /** Fields left with a time that cannot be read. */
  const [errors, setErrors] = useState(NO_ERRORS);
  const { situation, firstWrong } = situationOf(lines, codes, KEPT);
  const agrees = codes.at(-1) === KEPT;
  const pending = drafts.some((draft, index) => draft !== lines[index]?.time);
  const ids = useId();
  /** The pressed button disappears, so keyboard focus goes to the new verdict. */
  const verdict = useRef<HTMLHeadingElement>(null);
  const [actions, setActions] = useState(0);
  useEffect(() => {
    if (actions > 0) verdict.current?.focus();
  }, [actions]);
  const act = (change: () => void) => () => {
    change();
    setActions((count) => count + 1);
  };

  function setDraft(index: number, draft: string) {
    setDrafts((current) => current.map((old, position) => (position === index ? draft : old)));
  }

  function markError(index: number, wrong: boolean) {
    setErrors((current) => {
      if (current.has(index) === wrong) return current;
      const next = new Set(current);
      if (wrong) next.add(index);
      else next.delete(index);
      return next;
    });
  }

  function setTime(index: number, time: string) {
    setLines((current) => current.map((line, position) => (position === index ? { ...line, time } : line)));
  }

  /** An unreadable time never reaches the notebook, so no code is made from it. */
  function type(index: number, draft: string) {
    setDraft(index, draft);
    const time = parseTime(draft);
    if (time === null) return;
    markError(index, false);
    if (time !== lines[index]?.time) setTime(index, time);
  }

  /** "0820" is shown as "08:20" once the field is left; an unreadable time is explained. */
  function leave(index: number) {
    const time = parseTime(drafts[index] ?? '');
    if (time === null) markError(index, true);
    else setDraft(index, time);
  }

  return {
    lines,
    firstWrong,
    errors,
    ids,
    t,
    drafts,
    type,
    leave,
    codes,
    agrees,
    situation,
    verdict,
    act,
    setTime,
    setDraft,
    markError,
    setCodes,
    pending,
    setLines,
    setDrafts,
    setErrors,
  };
}

function NotebookVerdict({
  situation,
  verdict,
  t,
  act,
  lines,
  setTime,
  setDraft,
  markError,
  setCodes,
  pending,
  setLines,
  setDrafts,
  setErrors,
}: ReturnType<typeof useNotebookState>) {
  return (
    <>
      <section className="discover-verdict" data-situation={situation}>
        <div aria-live="polite">
          <h2 ref={verdict} tabIndex={-1}>
            {t[situation]}
          </h2>
          <p>{t[`${situation}Text`]}</p>
        </div>
        <div className="discover-verdict-buttons">
          {situation === 'intact' ? (
            <button
              type="button"
              className="ops-button"
              onClick={act(() => {
                const index = lines.findIndex((line) => line.name === TRY.name);
                setTime(index, TRY.time);
                setDraft(index, TRY.time);
                markError(index, false);
              })}
            >
              {t.tryChange}
            </button>
          ) : null}
          {situation === 'changed' ? (
            <button type="button" className="ops-button" onClick={act(() => setCodes(codesOf(lines)))}>
              {t.redo}
            </button>
          ) : null}
          {situation === 'intact' && !pending ? null : (
            <button
              type="button"
              className="ops-button"
              onClick={act(() => {
                setLines(EXAMPLE);
                setCodes(FIRST_CODES);
                setDrafts(FIRST_DRAFTS);
                setErrors(NO_ERRORS);
              })}
            >
              {t.reset}
            </button>
          )}
        </div>
      </section>
    </>
  );
}

export function Notebook(props: Parameters<typeof useNotebookState>[0]) {
  const model = useNotebookState(props);
  const { lines, firstWrong, errors, ids, t, drafts, type, leave, codes, agrees } = model;
  return (
    <>
      <div className="discover-board">
        <ol className="ops-panel discover-lines">
          {lines.map(({ name }, index) => {
            const employeeLabel = `${t.person} ${index + 1}`;
            const wrong = firstWrong >= 0 && index >= firstWrong;
            const unreadable = errors.has(index);
            const errorId = `${ids}-time-${index}`;
            return (
              <li key={name} data-wrong={wrong || undefined}>
                <strong>
                  <bdi>{employeeLabel}</bdi>
                </strong>
                <input
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={5}
                  dir="ltr"
                  aria-label={`${t.timeOf} ${employeeLabel}`}
                  aria-invalid={unreadable || undefined}
                  aria-describedby={unreadable ? errorId : undefined}
                  value={drafts[index] ?? ''}
                  onChange={(event) => type(index, event.target.value)}
                  onBlur={() => leave(index)}
                />
                <span className="ops-number discover-code">
                  <span className="sr-only">{t.code} </span>
                  {codes[index]}
                </span>
                <span className="discover-word">{wrong ? t.wrong : ''}</span>
                {unreadable ? (
                  <p id={errorId} className="discover-error">
                    {t.invalidTime}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ol>
        <div className="ops-panel discover-phone" data-wrong={!agrees || undefined}>
          <h2>{t.phone}</h2>
          <p>{t.keeps}</p>
          <p className="ops-number discover-code">{KEPT}</p>
          <p className="discover-word">{agrees ? t.same : t.different}</p>
        </div>
      </div>
      <p className="discover-rule">{t.rule}</p>
      <NotebookVerdict {...model} />
    </>
  );
}
