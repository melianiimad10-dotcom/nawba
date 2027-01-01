'use client';

import type { MfaSetupDto } from '@nawba/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { FormFeedback } from '@/components/ui/form-feedback';
import { Panel, PanelBody, PanelHeader } from '@/components/ui/panel';
import type { SecurityCopy } from './copy';
import { securityRequest } from './request';

type Step = { name: 'idle' } | { name: 'scan'; setup: MfaSetupDto } | { name: 'codes'; codes: string[] };

/** The secret stays in the page: the QR code is drawn by the browser itself. */
function SetupCode({ setup, t }: { setup: MfaSetupDto; t: SecurityCopy }) {
  const [image, setImage] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void import('qrcode')
      .then((library) => library.toDataURL(setup.otpauthUrl, { width: 440, margin: 2 }))
      .then((url) => active && setImage(url))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [setup.otpauthUrl]);
  return (
    <div className="security-setup">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {image ? <img src={image} alt="" width={220} height={220} /> : null}
      <div>
        <p>{t.scan}</p>
        <p className="security-muted">{t.manual}</p>
        <code dir="ltr">{setup.secret.match(/.{1,4}/g)?.join(' ')}</code>
      </div>
    </div>
  );
}

function useMfaPanelState({
  enabled,
  codesLeft,
  t,
}: {
  enabled: boolean;
  codesLeft: number;
  t: SecurityCopy;
}) {
  const router = useRouter();
  const [step, setStep] = useState<Step>({ name: 'idle' });
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function send<T>(action: string, body: object): Promise<T | null> {
    setPending(true);
    setError(null);
    const result = await securityRequest<T>(`mfa/${action}`, 'POST', body);
    setPending(false);
    if ('data' in result) return result.data;
    setError(t[result.failure]);
    return null;
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (enabled) {
      if (!(await send('disable', { password, code }))) return;
      router.refresh();
    } else if (step.name === 'idle') {
      const setup = await send<MfaSetupDto>('setup', { password });
      if (!setup) return;
      setStep({ name: 'scan', setup });
    } else {
      const result = await send<{ recoveryCodes: string[] }>('enable', { code });
      if (!result) return;
      setStep({ name: 'codes', codes: result.recoveryCodes });
    }
    setPassword('');
    setCode('');
  }

  const needsPassword = enabled || step.name === 'idle';
  const needsCode = enabled || step.name === 'scan';
  return {
    t,
    enabled,
    step,
    setStep,
    router,
    onSubmit,
    codesLeft,
    needsPassword,
    password,
    setPassword,
    needsCode,
    code,
    setCode,
    error,
    pending,
  };
}

function MfaActions({
  step,
  t,
  setStep,
  router,
  onSubmit,
  enabled,
  codesLeft,
  needsPassword,
  password,
  setPassword,
  needsCode,
  code,
  setCode,
  error,
  pending,
}: ReturnType<typeof useMfaPanelState>) {
  return (
    <>
      {step.name === 'codes' ? (
        <RecoveryCodes
          codes={step.codes}
          t={t}
          done={() => {
            setStep({ name: 'idle' });
            router.refresh();
          }}
        />
      ) : (
        <form className="security-form" onSubmit={onSubmit}>
          {step.name === 'scan' ? <SetupCode setup={step.setup} t={t} /> : null}
          {enabled ? (
            <p>
              {t.left} : <strong>{codesLeft}</strong>
            </p>
          ) : null}
          {needsPassword ? (
            <Field id="security-password" label={t.password}>
              {(props) => (
                <input
                  {...props}
                  type="password"
                  dir="ltr"
                  autoComplete="current-password"
                  minLength={8}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              )}
            </Field>
          ) : null}
          {needsCode ? (
            <Field id="security-code" label={enabled ? t.anyCode : t.code}>
              {(props) => (
                <input
                  {...props}
                  dir="ltr"
                  autoComplete="one-time-code"
                  maxLength={16}
                  required
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                />
              )}
            </Field>
          ) : null}
          <FormFeedback error={error} />
          <Button type="submit" variant={enabled ? 'danger' : 'primary'} loading={pending}>
            {enabled ? t.disable : step.name === 'idle' ? t.start : t.confirm}
          </Button>
        </form>
      )}
    </>
  );
}

export function MfaPanel(props: Parameters<typeof useMfaPanelState>[0]) {
  const model = useMfaPanelState(props);
  const { t, enabled } = model;
  return (
    <Panel>
      <PanelHeader
        title={t.mfa}
        description={t.mfaHint}
        actions={<Badge tone={enabled ? 'success' : 'warning'}>{enabled ? t.on : t.off}</Badge>}
      />
      <PanelBody>
        <MfaActions {...model} />
      </PanelBody>
    </Panel>
  );
}

function RecoveryCodes({ codes, t, done }: { codes: string[]; t: SecurityCopy; done: () => void }) {
  return (
    <div className="security-codes">
      <h3>{t.codes}</h3>
      <p>{t.codesHint}</p>
      <ul dir="ltr">
        {codes.map((value) => (
          <li key={value}>{value}</li>
        ))}
      </ul>
      <Button variant="primary" onClick={done}>
        {t.done}
      </Button>
    </div>
  );
}
