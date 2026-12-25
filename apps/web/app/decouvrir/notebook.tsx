'use client';

import { useState } from 'react';
import { codesOf, EXAMPLE, situationOf } from '@/lib/discover/notebook';
import type { DiscoverCopy } from './copy';

const FIRST_CODES = codesOf(EXAMPLE);
/** Kept on the phone before anybody cheats. */
const KEPT = FIRST_CODES[FIRST_CODES.length - 1];

export function Notebook({ t }: { t: DiscoverCopy }) {
  const [lines, setLines] = useState(EXAMPLE);
  const [codes, setCodes] = useState(FIRST_CODES);
  const { situation, firstWrong } = situationOf(lines, codes, KEPT);
  const agrees = codes.at(-1) === KEPT;

  function changeTime(index: number, time: string) {
    setLines((current) =>
      current.map((line, position) => (position === index ? { ...line, time } : line)),
    );
  }

  return (
    <>
      <div className="discover-board">
        <ol className="ops-panel discover-lines">
          {lines.map(({ name, time }, index) => {
            const wrong = firstWrong >= 0 && index >= firstWrong;
            return (
              <li key={name} data-wrong={wrong || undefined}>
                <strong>
                  <bdi>{name}</bdi>
                </strong>
                <input
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={5}
                  dir="ltr"
                  aria-label={`${t.timeOf} ${name}`}
                  value={time}
                  onChange={(event) => changeTime(index, event.target.value)}
                />
                <span className="ops-number discover-code">
                  <span className="sr-only">{t.code} </span>
                  {codes[index]}
                </span>
                <span className="discover-word">{wrong ? t.wrong : ''}</span>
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
      <section className="discover-verdict" data-situation={situation} aria-live="polite">
        <h2>{t[situation]}</h2>
        <p>{t[`${situation}Text`]}</p>
        <div>
          {situation === 'changed' ? (
            <button
              type="button"
              className="ops-button"
              onClick={() => setCodes(codesOf(lines))}
            >
              {t.redo}
            </button>
          ) : null}
          {situation === 'intact' ? null : (
            <button
              type="button"
              className="ops-button"
              onClick={() => {
                setLines(EXAMPLE);
                setCodes(FIRST_CODES);
              }}
            >
              {t.reset}
            </button>
          )}
        </div>
      </section>
    </>
  );
}
