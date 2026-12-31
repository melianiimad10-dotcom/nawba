'use client';

import type { MyDataDocument } from '@nawba/shared';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { FormFeedback } from '@/components/ui/form-feedback';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel';
import type { Locale } from '@/lib/i18n/types';
import type { MyDataCopy } from './copy';
import { ExportResult } from './export-result';
import { fileName, requestCopy, saveFile, type ExportFailure } from './model';

function saveJson(copy: MyDataDocument) {
  const content = JSON.stringify(copy, null, 2);
  saveFile(fileName(copy, 'my-data', 'json'), content, 'application/json');
}

/** The copy lives in this page only: leaving it forgets the data. */
export function ExportPanel({ locale, t }: { locale: Locale; t: MyDataCopy }) {
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<ExportFailure | null>(null);
  const [copy, setCopy] = useState<MyDataDocument | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setFailure(null);
    const result = await requestCopy(password, locale);
    setPending(false);
    setPassword('');
    if ('failure' in result) {
      setFailure(result.failure);
      return;
    }
    setCopy(result.copy);
    saveJson(result.copy);
  }

  return (
    <>
      <Panel>
        <PanelHeader title={t.download} description={t.audit} />
        <PanelBody>
          <form className="my-data-form" onSubmit={onSubmit}>
            <p className="my-data-warning">{t.warning}</p>
            <Field id="my-data-password" label={t.password} hint={t.passwordHint}>
              {(props) => (
                <input
                  {...props}
                  type="password"
                  dir="ltr"
                  autoComplete="current-password"
                  maxLength={128}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              )}
            </Field>
            <FormFeedback
              error={failure ? t[failure] : null}
              success={copy && !failure ? t.ready : null}
            />
            <Button type="submit" variant="primary" loading={pending}>
              {t.submit}
            </Button>
          </form>
        </PanelBody>
      </Panel>
      {copy ? <ExportResult copy={copy} onSaveJson={() => saveJson(copy)} t={t} /> : null}
    </>
  );
}
