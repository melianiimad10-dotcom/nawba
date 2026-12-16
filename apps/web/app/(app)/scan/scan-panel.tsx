'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { QrScanResponse } from '@nawba/shared';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { FormFeedback } from '@/components/ui/form-feedback';
import { resolveApiErrorMessage } from '@/lib/api-error';
import type { Messages } from '@/lib/i18n/types';
import { useI18n } from '@/lib/i18n/client';
import { CameraScanner } from './camera-scanner';

function readHashToken(): string | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash.replace(/^#/, '');
  if (!hash) return null;
  return new URLSearchParams(hash).get('token');
}

function ScanOutcomeAlert({
  result,
  t,
}: {
  result: QrScanResponse;
  t: Messages['qr'];
}) {
  const ok = result.result === 'success';
  return (
    <div
      className={ok ? 'alert alert-success' : 'alert alert-danger'}
      role={ok ? 'status' : 'alert'}
    >
      <p>{ok ? t.scanSuccess : t.results[result.result]}</p>
      {result.action ? <p>{t.actions[result.action]}</p> : null}
      {result.reconciled ? <p>{t.scanReconciled}</p> : null}
    </div>
  );
}

/** Effect that copies a scan token from the URL fragment into the field. */
function useHashToken(
  setToken: (value: string) => void,
  setNotice: (value: string | null) => void,
  detected: string,
) {
  useEffect(() => {
    const hashToken = readHashToken();
    if (hashToken) {
      setToken(hashToken);
      setNotice(detected);
    }
  }, [detected]);
}

/** Manual token submission state and QR scan request handler. */
function useQrScanRequest(messages: Messages) {
  const router = useRouter();
  const t = messages.qr;
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<QrScanResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef<string | null>(null);
  const submitInFlight = useRef(false);

  function nextRequestId(): string {
    if (!requestId.current) {
      requestId.current = crypto.randomUUID();
    }
    return requestId.current;
  }

  function resetRequestId() {
    requestId.current = null;
  }

  async function submit(value: string) {
    const trimmed = value.trim();
    if (trimmed.length < 20) {
      setError(t.invalidToken);
      return;
    }
    if (submitInFlight.current) return;

    submitInFlight.current = true;
    setPending(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch('/api/attendance/qr/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: trimmed,
          clientRequestId: nextRequestId(),
        }),
      });
      if (!response.ok) {
        if (response.status === 400) requestId.current = null;
        setError(
          resolveApiErrorMessage(response.status, messages.errors, t.scanError),
        );
        return;
      }
      const data = (await response.json()) as QrScanResponse;
      requestId.current = null;
      setResult(data);
      router.refresh();
    } catch {
      setError(messages.errors.network);
    } finally {
      submitInFlight.current = false;
      setPending(false);
    }
  }

  return { pending, result, error, submit, resetRequestId };
}

/** Manual QR token text area. */
function ScanTokenField({
  token,
  onChange,
  pending,
  t,
}: {
  token: string;
  onChange: (value: string) => void;
  pending: boolean;
  t: Messages['qr'];
}) {
  return (
    <Field id="qr-token" label={t.token}>
      {(props) => (
        <textarea
          {...props}
          value={token}
          onChange={(event) => onChange(event.target.value)}
          placeholder={t.tokenPlaceholder}
          rows={4}
          spellCheck={false}
          disabled={pending}
        />
      )}
    </Field>
  );
}

/** Employee QR check-in/out workspace supporting camera scanning and manual tokens. */
export function ScanPanel() {
  const { messages } = useI18n();
  const t = messages.qr;
  const [token, setToken] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const scan = useQrScanRequest(messages);

  useHashToken(setToken, setNotice, t.detected);

  async function handleScannedToken(scanned: string) {
    const trimmed = scanned.trim();
    scan.resetRequestId();
    setToken(trimmed);
    setNotice(t.cameraDetected);
    await scan.submit(trimmed);
  }

  function changeToken(value: string) {
    setToken(value);
    setNotice(null);
    scan.resetRequestId();
  }

  return (
    <div className="stack">
      <CameraScanner
        onToken={(value) => void handleScannedToken(value)}
        disabled={scan.pending}
      />
      <div
        className="scan-separator"
        role="separator"
        aria-label={t.manualFallback}
      >
        <span>{t.manualFallback}</span>
      </div>
      <ScanTokenField
        token={token}
        onChange={changeToken}
        pending={scan.pending}
        t={t}
      />
      {notice ? (
        <p className="alert alert-success" role="status">
          {notice}
        </p>
      ) : null}
      <div className="form-actions">
        <Button
          type="button"
          variant="primary"
          loading={scan.pending}
          disabled={scan.pending || token.trim().length < 20}
          onClick={() => void scan.submit(token)}
        >
          {scan.pending ? t.submitting : t.submit}
        </Button>
      </div>
      {scan.result ? <ScanOutcomeAlert result={scan.result} t={t} /> : null}
      <FormFeedback error={scan.error} />
    </div>
  );
}
