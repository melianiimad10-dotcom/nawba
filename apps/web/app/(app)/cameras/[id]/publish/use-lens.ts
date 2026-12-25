'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  describeCameraError,
  getCameraSupport,
  stopMediaStream,
  type CameraErrorReason,
  type CameraSupportReason,
} from '@/lib/qr/camera';

export type Lens = 'environment' | 'user';
export type LensProblem = CameraErrorReason | CameraSupportReason;

/** Video only: the microphone is never part of the request. */
function constraintsFor(lens: Lens): MediaStreamConstraints {
  return {
    audio: false,
    video: {
      facingMode: { ideal: lens },
      width: { ideal: 1280 },
      height: { ideal: 720 },
      frameRate: { ideal: 25, max: 30 },
    },
  };
}

/** Owns the lens of this device: opening, switching, and always closing it. */
export function useLens() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [facing, setFacing] = useState<Lens>('environment');
  const [opening, setOpening] = useState(false);
  const [problem, setProblem] = useState<LensProblem | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  /** Changes at each request: a late answer is closed, never shown. */
  const request = useRef(0);

  const close = useCallback(() => {
    request.current += 1;
    stopMediaStream(streamRef.current);
    streamRef.current = null;
    setStream(null);
    setOpening(false);
  }, []);

  const open = useCallback(
    async (wanted: Lens): Promise<MediaStreamTrack | null> => {
      const support = getCameraSupport(navigator, window.isSecureContext);
      if (!support.supported) {
        setProblem(support.reason);
        return null;
      }
      // Phones cannot open two lenses at once, so the first one closes before.
      close();
      const current = request.current;
      setFacing(wanted);
      setProblem(null);
      setOpening(true);
      try {
        const next = await navigator.mediaDevices.getUserMedia(constraintsFor(wanted));
        if (current !== request.current) {
          stopMediaStream(next);
          return null;
        }
        streamRef.current = next;
        setStream(next);
        return next.getVideoTracks()[0] ?? null;
      } catch (error) {
        if (current === request.current) setProblem(describeCameraError(error));
        return null;
      } finally {
        if (current === request.current) setOpening(false);
      }
    },
    [close],
  );

  /** The device took the lens away and reopening it did not help. */
  const giveUp = useCallback(() => {
    close();
    setProblem('aborted');
  }, [close]);

  useEffect(() => close, [close]);

  const track = useCallback(() => streamRef.current?.getVideoTracks()[0] ?? null, []);
  return { stream, facing, opening, problem, open, close, giveUp, track };
}
