'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  comparisonCode,
  headToQr,
  type CompareResult,
  type TreeHead,
} from '@nawba/shared/dist/witness';
import { Button } from '@/components/ui/button';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel';
import type { WitnessOwner } from '@/lib/witness/store';
import { CameraScanner } from '../scan/camera-scanner';
import type { WitnessDisplay } from './display';

type Result = CompareResult | 'offline';

const ALARMING: readonly Result[] = ['different', 'conflict'];

/** Picture of the signed state; the written code works without it. */
function useQrImage(head: TreeHead): string | null {
  const [image, setImage] = useState<string | null>(null);
  const text = headToQr(head);
  useEffect(() => {
    let active = true;
    void import('qrcode')
      .then(({ toDataURL }) => toDataURL(text, { width: 520, margin: 2 }))
      .then((url) => active && setImage(url))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [text]);
  return image;
}

/** Show my state and check a colleague's, so nobody is shown another history. */
export function ComparePanel({
  owner,
  head,
  display: { t },
}: {
  owner: WitnessOwner;
  head: TreeHead;
  display: WitnessDisplay;
}) {
  const image = useQrImage(head);
  const [text, setText] = useState('');
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  async function compare(value: string) {
    setPending(true);
    setResult(null);
    const load = import('@/lib/witness/watch');
    setResult(
      await load
        .then(({ compareCodes }) => compareCodes(owner, value))
        .catch(() => 'offline' as const),
    );
    setPending(false);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void compare(text);
  }

  return (
    <Panel>
      <PanelHeader title={t.compare} description={t.compareHint} />
      <PanelBody className="witness-compare">
        <div className="ledger-body">
          <h3>{t.code}</h3>
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="witness-qr" src={image} alt={t.qr} />
          ) : null}
          <code className="witness-code" dir="ltr">
            {comparisonCode(head)}
          </code>
          <p className="witness-note">{t.codeHint}</p>
        </div>
        <div className="ledger-body">
          <h3>{t.scan}</h3>
          <CameraScanner onToken={compare} disabled={pending} />
          <form className="ledger-body" onSubmit={submit}>
            <label className="field">
              <span>{t.type}</span>
              <input
                dir="ltr"
                value={text}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={60}
                required
                onChange={(event) => {
                  setText(event.target.value);
                  setResult(null);
                }}
              />
            </label>
            <div className="ledger-actions">
              <Button type="submit" loading={pending}>
                {t.compareAction}
              </Button>
            </div>
          </form>
          {result ? <Answer result={result} t={t} /> : null}
        </div>
      </PanelBody>
    </Panel>
  );
}

function Answer({ result, t }: { result: Result; t: WitnessDisplay['t'] }) {
  const text = result === 'offline' ? t.offline : t.results[result];
  if (result === 'same') {
    return (
      <p className="alert alert-success" role="status">
        {text}
      </p>
    );
  }
  const tone = ALARMING.includes(result) ? 'alert-danger' : 'witness-warning';
  return (
    <p className={`alert ${tone}`} role="alert">
      {text}
    </p>
  );
}
