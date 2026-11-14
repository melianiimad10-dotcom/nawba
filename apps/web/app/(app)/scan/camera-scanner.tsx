'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ScanLine } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/client';
import {
  describeCameraError,
  getCameraSupport,
  stopMediaStream,
  type CameraErrorReason,
} from '@/lib/qr/camera';
import { extractQrToken } from '@/lib/qr/scan-token';

type ScannerStatus = 'idle' | 'starting' | 'scanning' | 'error';

type ScannerErrorKey =
  | CameraErrorReason
  | 'unsupported'
  | 'insecure'
  | 'invalid_qr';

interface NativeBarcodeDetector {
  detect(source: CanvasImageSource): Promise<Array<{ rawValue?: string }>>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): NativeBarcodeDetector;
  getSupportedFormats?: () => Promise<string[]>;
}

type JsQrDecoder = (
  data: Uint8ClampedArray,
  width: number,
  height: number,
  options?: { inversionAttempts?: 'dontInvert' },
) => { data: string } | null;

const DECODE_INTERVAL_MS = 250;

export function CameraScanner({
  onToken,
  disabled = false,
}: {
  onToken: (token: string) => void;
  disabled?: boolean;
}) {
  const { messages } = useI18n();
  const t = messages.qr;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const detectorRef = useRef<NativeBarcodeDetector | null>(null);
  const decoderRef = useRef<JsQrDecoder | null>(null);
  const stoppedRef = useRef(true);
  const busyRef = useRef(false);
  const [status, setStatus] = useState<ScannerStatus>('idle');
  const [errorKey, setErrorKey] = useState<ScannerErrorKey | null>(null);

  const stop = useCallback(() => {
    stoppedRef.current = true;

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    stopMediaStream(streamRef.current);
    streamRef.current = null;
    detectorRef.current = null;

    const video = videoRef.current;
    if (video) {
      video.pause();
      video.srcObject = null;
    }
  }, []);

  useEffect(
    () => () => {
      busyRef.current = false;
      stop();
    },
    [stop],
  );

  useEffect(() => {
    function handleVisibilityChange() {
      if (document.visibilityState === 'hidden') {
        busyRef.current = false;
        stop();
        setStatus((current) =>
          current === 'error' ? current : 'idle',
        );
      }
    }

    document.addEventListener(
      'visibilitychange',
      handleVisibilityChange,
    );
    return () =>
      document.removeEventListener(
        'visibilitychange',
        handleVisibilityChange,
      );
  }, [stop]);

  function errorMessage(key: ScannerErrorKey): string {
    switch (key) {
      case 'denied':
        return t.cameraDenied;
      case 'security':
        return t.cameraSecurity;
      case 'not_found':
        return t.cameraNotFound;
      case 'in_use':
        return t.cameraInUse;
      case 'constraint':
        return t.cameraConstraint;
      case 'aborted':
        return t.cameraAborted;
      case 'unsupported':
        return t.cameraUnsupported;
      case 'insecure':
        return t.cameraInsecure;
      case 'invalid_qr':
        return t.invalidQr;
      default:
        return t.cameraError;
    }
  }

  function fail(key: ScannerErrorKey) {
    stop();
    busyRef.current = false;
    setErrorKey(key);
    setStatus('error');
  }

  async function prepareDecoder(): Promise<boolean> {
    const ctor = (
      window as unknown as {
        BarcodeDetector?: BarcodeDetectorConstructor;
      }
    ).BarcodeDetector;

    if (ctor) {
      try {
        if (ctor.getSupportedFormats) {
          const formats = await ctor.getSupportedFormats();
          if (!formats.includes('qr_code')) {
            throw new Error('qr_code format unsupported');
          }
        }

        detectorRef.current = new ctor({ formats: ['qr_code'] });
        return true;
      } catch {
        detectorRef.current = null;
      }
    }

    try {
      const loaded = (await import('jsqr')) as unknown as {
        default?: JsQrDecoder;
      };
      decoderRef.current =
        loaded.default ?? (loaded as unknown as JsQrDecoder);
      return typeof decoderRef.current === 'function';
    } catch {
      return false;
    }
  }

  function scheduleDecode() {
    if (stoppedRef.current) {
      return;
    }

    timerRef.current = window.setTimeout(() => {
      void decodeFrame();
    }, DECODE_INTERVAL_MS);
  }

  async function decodeFrame() {
    if (stoppedRef.current) {
      return;
    }

    const video = videoRef.current;

    if (!video || video.readyState < 2 || video.videoWidth === 0) {
      scheduleDecode();
      return;
    }

    let raw: string | null = null;

    try {
      if (detectorRef.current) {
        const codes = await detectorRef.current.detect(video);
        raw =
          codes.find((code) => Boolean(code.rawValue))?.rawValue ??
          null;
      } else if (decoderRef.current) {
        const canvas = canvasRef.current;
        const context = canvas?.getContext('2d', {
          willReadFrequently: true,
        });

        if (canvas && context) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          context.drawImage(
            video,
            0,
            0,
            canvas.width,
            canvas.height,
          );
          const image = context.getImageData(
            0,
            0,
            canvas.width,
            canvas.height,
          );
          const decoded = decoderRef.current(
            image.data,
            image.width,
            image.height,
            { inversionAttempts: 'dontInvert' },
          );
          raw = decoded?.data ?? null;
        }
      }
    } catch {
      // A single failed frame must not close the scanner.
      scheduleDecode();
      return;
    }

    if (!raw) {
      scheduleDecode();
      return;
    }

    // The stream may have been closed while a frame was decoding.
    if (stoppedRef.current) {
      return;
    }

    stop();
    const parsed = extractQrToken(raw);

    if (!parsed.ok) {
      setErrorKey('invalid_qr');
      setStatus('error');
      return;
    }

    setErrorKey(null);
    setStatus('idle');
    onToken(parsed.token);
  }

  async function start() {
    if (
      busyRef.current ||
      status === 'starting' ||
      status === 'scanning'
    ) {
      return;
    }

    busyRef.current = true;
    setErrorKey(null);

    const support = getCameraSupport(
      navigator,
      window.isSecureContext,
    );

    if (!support.supported) {
      fail(support.reason);
      return;
    }

    setStatus('starting');
    stoppedRef.current = false;

    const decoderReady = await prepareDecoder();

    if (stoppedRef.current) {
      busyRef.current = false;
      return;
    }

    if (!decoderReady) {
      fail('unknown');
      return;
    }

    let stream: MediaStream;

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
    } catch (error) {
      fail(describeCameraError(error));
      return;
    }

    if (stoppedRef.current) {
      stopMediaStream(stream);
      busyRef.current = false;
      return;
    }

    const video = videoRef.current;

    if (!video) {
      stopMediaStream(stream);
      busyRef.current = false;
      setStatus('idle');
      return;
    }

    streamRef.current = stream;
    video.srcObject = stream;
    setStatus('scanning');
    busyRef.current = false;

    try {
      await video.play();
    } catch {
      // Autoplay failures are non-fatal; the decode loop waits for frames.
    }

    for (const track of stream.getTracks()) {
      track.addEventListener(
        'ended',
        () => {
          if (!stoppedRef.current) {
            stop();
            setStatus('idle');
          }
        },
        { once: true },
      );
    }

    scheduleDecode();
  }

  const active = status === 'starting' || status === 'scanning';

  const statusText =
    status === 'starting'
      ? t.cameraStarting
      : status === 'scanning'
        ? t.cameraScanning
        : status === 'error'
          ? t.cameraStatusError
          : t.cameraHint;

  return (
    <div className="scanner">
      <div className="scanner-head">
        <p
          className="scanner-status"
          role="status"
          aria-live="polite"
        >
          {statusText}
        </p>
        {active ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              busyRef.current = false;
              stop();
              setStatus('idle');
            }}
          >
            {t.cameraClose}
          </Button>
        ) : null}
      </div>

      <div
        className={`scanner-frame${
          active ? '' : ' scanner-frame-hidden'
        }`}
        aria-hidden={!active}
      >
        <video
          ref={videoRef}
          className="scanner-video"
          muted
          playsInline
          aria-label={t.cameraVideoLabel}
        />
        <div className="scanner-corners" aria-hidden="true" />
        <canvas
          ref={canvasRef}
          className="scanner-canvas"
          aria-hidden="true"
        />
      </div>

      {errorKey ? (
        <p className="alert alert-danger" role="alert">
          {errorMessage(errorKey)}
        </p>
      ) : null}

      <div className="form-actions">
        {status === 'idle' || status === 'error' ? (
          <Button
            type="button"
            variant="primary"
            size="sm"
            leadingIcon={
              <ScanLine size={16} aria-hidden="true" />
            }
            onClick={() => void start()}
            disabled={disabled}
          >
            {status === 'error' ? t.cameraRetry : t.cameraStart}
          </Button>
        ) : null}
      </div>

      <p className="muted scanner-note">{t.cameraPrivacy}</p>
    </div>
  );
}
