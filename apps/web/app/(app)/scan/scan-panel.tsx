'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { QrScanResponse } from '@workforce/shared';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { useI18n } from '@/lib/i18n/client';
import { CameraScanner } from './camera-scanner';

function readHashToken(): string | null {
  if (typeof window === 'undefined') {
    return null;
  }

  const hash = window.location.hash.replace(/^#/, '');
  if (!hash) {
    return null;
  }

  const params = new URLSearchParams(hash);
  return params.get('token');
}

export function ScanPanel() {
  const router = useRouter();
  const { messages } = useI18n();
  const t = messages.qr;
  const [token, setToken] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<QrScanResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef<string | null>(null);
  const submitInFlight = useRef(false);

  useEffect(() => {
    const hashToken = readHashToken();
    if (hashToken) {
      setToken(hashToken);
      setNotice(t.detected);
    }
  }, [t.detected]);

  function nextRequestId(): string {
    if (!requestId.current) {
      requestId.current = crypto.randomUUID();
    }
    return requestId.current;
  }

  async function submit(value: string) {
    const trimmed = value.trim();

    if (trimmed.length < 20) {
      setError(t.invalidToken);
      return;
    }

    if (submitInFlight.current) {
      return;
    }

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
        // A validation rejection is deterministic; the next attempt is a
        // new logical action and must not reuse the request id.
        if (response.status === 400) {
          requestId.current = null;
        }

        setError(
          response.status === 401
            ? messages.errors.unauthorized
            : response.status === 403
              ? messages.errors.forbidden
              : response.status === 400
                ? messages.errors.validation
                : t.scanError,
        );
        return;
      }

      const data = (await response.json()) as QrScanResponse;
      requestId.current = null;
      setResult(data);
      router.refresh();
    } catch {
      // Keep the request id so a retry is idempotent on the server.
      setError(messages.errors.network);
    } finally {
      submitInFlight.current = false;
      setPending(false);
    }
  }

  async function handleScannedToken(scanned: string) {
    const trimmed = scanned.trim();
    requestId.current = crypto.randomUUID();
    setToken(trimmed);
    setNotice(t.cameraDetected);
    setError(null);
    setResult(null);
    await submit(trimmed);
  }

  function handleManualChange(value: string) {
    setToken(value);
    setNotice(null);
    requestId.current = null;
  }

  return (
    <div className="stack">
      <CameraScanner
        onToken={(value) => void handleScannedToken(value)}
        disabled={pending}
      />

      <div
        className="scan-separator"
        role="separator"
        aria-label={t.manualFallback}
      >
        <span>{t.manualFallback}</span>
      </div>

      <Field id="qr-token" label={t.token}>
        {(props) => (
          <textarea
            {...props}
            value={token}
            onChange={(event) =>
              handleManualChange(event.target.value)
            }
            placeholder={t.tokenPlaceholder}
            rows={4}
            spellCheck={false}
            disabled={pending}
          />
        )}
      </Field>

      {notice ? (
        <p className="alert alert-success" role="status">
          {notice}
        </p>
      ) : null}

      <div className="form-actions">
        <Button
          type="button"
          variant="primary"
          loading={pending}
          disabled={pending || token.trim().length < 20}
          onClick={() => void submit(token)}
        >
          {pending ? t.submitting : t.submit}
        </Button>
      </div>

      {result ? (
        <div
          className={
            result.result === 'success'
              ? 'alert alert-success'
              : 'alert alert-danger'
          }
          role={result.result === 'success' ? 'status' : 'alert'}
        >
          <p>
            {result.result === 'success'
              ? t.scanSuccess
              : t.results[result.result]}
          </p>
          {result.action ? <p>{t.actions[result.action]}</p> : null}
          {result.reconciled ? <p>{t.scanReconciled}</p> : null}
        </div>
      ) : null}

      {error ? (
        <p className="alert alert-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
