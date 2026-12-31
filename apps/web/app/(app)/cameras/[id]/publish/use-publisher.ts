'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { EMPTY_SNAPSHOT, MediaLink, type LinkState } from '@/lib/media/link';
import type { PublishConnection } from '@/lib/media/whip';
import { publishSource } from '../../camera-api';
import { useLens, type Lens } from './use-lens';
import { useWakeLock } from './use-wake-lock';

/** A lens lost again this soon after opening is not reopened. */
const LENS_STABLE_AFTER_MS = 5000;

const STOPPED: readonly LinkState[] = ['idle', 'refused', 'disabled'];

/** The lens of this device and its live link to one camera. */
export function usePublisher(cameraId: string) {
  const lens = useLens();
  const { facing, stream, open, close, giveUp, track } = lens;
  const [snapshot, setSnapshot] = useState(EMPTY_SNAPSHOT);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [interrupted, setInterrupted] = useState(false);
  const linkRef = useRef<MediaLink | null>(null);
  const connection = useRef<PublishConnection | null>(null);
  const filming = !STOPPED.includes(snapshot.state);
  const awake = useWakeLock(filming);

  const { start, stop, release } = usePublishControls(linkRef, close, setInterrupted, setStartedAt);

  /** Change lens; a running link continues with the new picture. */
  const switchLens = useCallback(
    async (wanted: Lens) => {
      const next = await open(wanted);
      if (!next) return stop();
      if (!filming) return;
      const replaced = connection.current?.replaceTrack(next);
      await replaced?.catch(() => linkRef.current?.restart());
    },
    [open, stop, filming],
  );

  useEffect(() => {
    const source = publishSource(cameraId, track, (next) => {
      connection.current = next;
    });
    const link = new MediaLink(source, setSnapshot);
    linkRef.current = link;
    window.addEventListener('pagehide', release);
    return () => {
      window.removeEventListener('pagehide', release);
      link.stop();
    };
  }, [cameraId, track, release]);

  // A call or another application can take the lens. Only that fires `ended`,
  // never our own closing.
  useEffect(() => {
    const current = stream?.getVideoTracks()[0];
    if (!current) return;
    const openedAt = Date.now();
    const onEnded = () => {
      if (Date.now() - openedAt >= LENS_STABLE_AFTER_MS) return void switchLens(facing);
      stop();
      giveUp();
    };
    current.addEventListener('ended', onEnded);
    return () => current.removeEventListener('ended', onEnded);
  }, [stream, facing, switchLens, stop, giveUp]);

  useEffect(() => {
    if (!filming) return;
    const onChange = () => {
      if (document.visibilityState === 'hidden') return setInterrupted(true);
      // Some phones end the capture while the page is hidden.
      if (track()?.readyState !== 'live') void switchLens(facing);
    };
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, [filming, track, facing, switchLens]);

  return {
    lens,
    snapshot,
    startedAt,
    interrupted,
    filming,
    awake,
    start,
    stop,
    release,
    switchLens,
  };
}

function usePublishControls(
  linkRef: { current: MediaLink | null },
  close: () => void,
  setInterrupted: (value: boolean) => void,
  setStartedAt: (value: number | null) => void,
) {
  const start = useCallback(() => {
    setInterrupted(false);
    setStartedAt(Date.now());
    linkRef.current?.restart();
  }, []);
  const stop = useCallback(() => {
    linkRef.current?.stop();
    setStartedAt(null);
  }, []);
  const release = useCallback(() => {
    stop();
    close();
  }, [stop, close]);
  return { start, stop, release };
}
