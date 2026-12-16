'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { ScanLine } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/client';
import {
  describeCameraError,
  getCameraSupport,
  stopMediaStream,
} from '@/lib/qr/camera';
import { extractQrToken } from '@/lib/qr/scan-token';
import {
  decodeVideoFrame,
  getScannerErrorMessage,
  loadQrDecoder,
  type JsQrDecoder,
  type NativeBarcodeDetector,
  type ScannerErrorKey,
} from './camera-decoder';

type ScannerStatus = 'idle' | 'starting' | 'scanning' | 'error';

type NullableRef<T> = { current: T | null };
type BoolRef = { current: boolean };

type ScannerContext = {
  videoRef: NullableRef<HTMLVideoElement>;
  canvasRef: NullableRef<HTMLCanvasElement>;
  streamRef: NullableRef<MediaStream>;
  timerRef: NullableRef<number>;
  detectorRef: NullableRef<NativeBarcodeDetector>;
  decoderRef: NullableRef<JsQrDecoder>;
  stoppedRef: BoolRef;
  busyRef: BoolRef;
  setStatus: Dispatch<SetStateAction<ScannerStatus>>;
  setErrorKey: Dispatch<SetStateAction<ScannerErrorKey | null>>;
};

const DECODE_INTERVAL_MS = 250;

/** Stops the stream and clears timers, detectors, and the video element. */
function useScannerStop(ctx: ScannerContext) {
  const { videoRef, streamRef, timerRef, detectorRef, stoppedRef } = ctx;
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

  const close = useCallback(() => {
    ctx.busyRef.current = false;
    stop();
    ctx.setStatus('idle');
  }, [stop]);

  return { stop, close };
}

/** Marks the scanner as failed and tears the stream down. */
function useScannerFail(ctx: ScannerContext, stop: () => void) {
  return useCallback(
    (key: ScannerErrorKey) => {
      stop();
      ctx.busyRef.current = false;
      ctx.setErrorKey(key);
      ctx.setStatus('error');
    },
    [stop],
  );
}

/** Requests an environment-facing camera stream or reports the failure key. */
async function requestCameraStream(
  fail: (key: ScannerErrorKey) => void,
): Promise<MediaStream | null> {
  try {
    return await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false,
    });
  } catch (error) {
    fail(describeCameraError(error));
    return null;
  }
}

/** Clears the scanner when the active camera track ends. */
function attachStreamEndedHandlers(
  stream: MediaStream,
  stoppedRef: BoolRef,
  stop: () => void,
  setStatus: Dispatch<SetStateAction<ScannerStatus>>,
) {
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
}

/** Reads video frames on an interval until a QR token is found or scanning stops. */
function useScannerDecode(
  ctx: ScannerContext,
  onToken: (token: string) => void,
  stop: () => void,
) {
  const { videoRef, canvasRef, detectorRef, decoderRef, timerRef, stoppedRef } =
    ctx;

  const decodeLoop = useCallback(async () => {
    if (stoppedRef.current) return;
    const video = videoRef.current;
    const scheduleNext = () => {
      if (!stoppedRef.current) {
        timerRef.current = window.setTimeout(
          () => void decodeLoop(),
          DECODE_INTERVAL_MS,
        );
      }
    };
    if (!video || video.readyState < 2 || video.videoWidth === 0) {
      scheduleNext();
      return;
    }

    let raw: string | null = null;
    try {
      raw = await decodeVideoFrame(
        video,
        canvasRef.current,
        detectorRef.current,
        decoderRef.current,
      );
    } catch {
      scheduleNext();
      return;
    }
    if (!raw) {
      scheduleNext();
      return;
    }
    if (stoppedRef.current) return;

    stop();
    const parsed = extractQrToken(raw);
    if (!parsed.ok) {
      ctx.setErrorKey('invalid_qr');
      ctx.setStatus('error');
      return;
    }
    ctx.setErrorKey(null);
    ctx.setStatus('idle');
    onToken(parsed.token);
  }, [onToken, stop]);

  return decodeLoop;
}

/** Opens the camera, loads the decoder, and starts the decode loop. */
function useScannerStart(
  ctx: ScannerContext,
  status: ScannerStatus,
  decodeLoop: () => Promise<void>,
  fail: (key: ScannerErrorKey) => void,
  stop: () => void,
) {
  const {
    videoRef,
    streamRef,
    detectorRef,
    decoderRef,
    stoppedRef,
    busyRef,
    setStatus,
    setErrorKey,
  } = ctx;

  return useCallback(async () => {
    if (busyRef.current || status === 'starting' || status === 'scanning') {
      return;
    }
    busyRef.current = true;
    setErrorKey(null);
    const support = getCameraSupport(navigator, window.isSecureContext);
    if (!support.supported) {
      fail(support.reason);
      return;
    }
    setStatus('starting');
    stoppedRef.current = false;
    const loaded = await loadQrDecoder();
    detectorRef.current = loaded.detector;
    decoderRef.current = loaded.decoder;
    if (stoppedRef.current) {
      busyRef.current = false;
      return;
    }
    if (!loaded.detector && !loaded.decoder) {
      fail('unknown');
      return;
    }

    const stream = await requestCameraStream(fail);
    if (!stream) return;

    const video = videoRef.current;
    if (stoppedRef.current || !video) {
      stopMediaStream(stream);
      busyRef.current = false;
      if (!video) setStatus('idle');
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
    attachStreamEndedHandlers(stream, stoppedRef, stop, setStatus);
    void decodeLoop();
  }, [decodeLoop, fail, status, stop]);
}

/** Clears the scanner on unmount and when the tab becomes hidden. */
function useScannerLifecycle(
  stop: () => void,
  busyRef: BoolRef,
  setStatus: Dispatch<SetStateAction<ScannerStatus>>,
) {
  useEffect(() => () => {
    busyRef.current = false;
    stop();
  }, [stop]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        busyRef.current = false;
        stop();
        setStatus((current) => (current === 'error' ? current : 'idle'));
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () =>
      document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [stop]);
}

function useCameraController(onToken: (token: string) => void) {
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

  const ctx: ScannerContext = {
    videoRef,
    canvasRef,
    streamRef,
    timerRef,
    detectorRef,
    decoderRef,
    stoppedRef,
    busyRef,
    setStatus,
    setErrorKey,
  };

  const { stop, close } = useScannerStop(ctx);
  const fail = useScannerFail(ctx, stop);
  const decodeLoop = useScannerDecode(ctx, onToken, stop);
  const start = useScannerStart(ctx, status, decodeLoop, fail, stop);
  useScannerLifecycle(stop, busyRef, setStatus);

  return { videoRef, canvasRef, status, errorKey, start, close };
}

/** Camera-based QR code scanner with live video preview and automatic stop. */
export function CameraScanner({
  onToken,
  disabled = false,
}: {
  onToken: (token: string) => void;
  disabled?: boolean;
}) {
  const { messages } = useI18n();
  const t = messages.qr;
  const { videoRef, canvasRef, status, errorKey, start, close } =
    useCameraController(onToken);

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
        <p className="scanner-status" role="status" aria-live="polite">
          {statusText}
        </p>
        {active ? (
          <Button type="button" variant="ghost" size="sm" onClick={close}>
            {t.cameraClose}
          </Button>
        ) : null}
      </div>
      <div
        className={`scanner-frame${active ? '' : ' scanner-frame-hidden'}`}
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
          {getScannerErrorMessage(errorKey, t)}
        </p>
      ) : null}
      <div className="form-actions">
        {status === 'idle' || status === 'error' ? (
          <Button
            type="button"
            variant="primary"
            size="sm"
            leadingIcon={<ScanLine size={16} aria-hidden="true" />}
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
