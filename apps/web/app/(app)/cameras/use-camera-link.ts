'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import type { CameraDto, CameraPurpose, CameraStatus } from '@nawba/shared';
import { EMPTY_SNAPSHOT, MediaLink, type LinkState } from '@/lib/media/link';
import { watchSource } from './camera-api';

const HIDDEN_TAB_GRACE_MS = 10_000;
const HIDDEN_TILE_GRACE_MS = 1500;

/**
 * True while the element can be seen. Leaving is confirmed after a short
 * wait, so a quick scroll or tab change does not cut the video.
 */
export function useOnScreen(ref: RefObject<HTMLElement | null>): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let inView = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      clearTimeout(timer);
      const tabVisible = document.visibilityState === 'visible';
      if (inView && tabVisible) return setShown(true);
      const grace = tabVisible ? HIDDEN_TILE_GRACE_MS : HIDDEN_TAB_GRACE_MS;
      timer = setTimeout(() => setShown(false), grace);
    };
    const observer = new IntersectionObserver((entries) => {
      inView = entries[entries.length - 1].isIntersecting;
      update();
    });
    observer.observe(element);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener('visibilitychange', update);
    };
  }, [ref]);
  return shown;
}

const CARRYING: readonly LinkState[] = ['connecting', 'live', 'frozen', 'reconnecting'];

/**
 * The listed status decides whether a link may start. A running link is not
 * cut because one status check failed: its own measurements are more exact.
 */
export function mayRun(status: CameraStatus, state: LinkState): boolean {
  if (status === 'disabled') return false;
  return status === 'online' || CARRYING.includes(state);
}

/** Live link to one camera while it is visible and a purpose is stated. */
export function useCameraLink(
  camera: CameraDto,
  purpose: CameraPurpose | null,
  visible: boolean,
) {
  const [snapshot, setSnapshot] = useState(EMPTY_SNAPSHOT);
  const linkRef = useRef<MediaLink | null>(null);
  const active = visible && purpose !== null && mayRun(camera.status, snapshot.state);
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    if (!purpose) return;
    const link = new MediaLink(watchSource(camera.id, purpose), setSnapshot);
    linkRef.current = link;
    const leave = () => link.stop();
    // A page restored from the browser's history cache runs no effect again.
    const comeBack = (event: PageTransitionEvent) => {
      if (event.persisted && activeRef.current) link.start();
    };
    window.addEventListener('pagehide', leave);
    window.addEventListener('pageshow', comeBack);
    return () => {
      window.removeEventListener('pagehide', leave);
      window.removeEventListener('pageshow', comeBack);
      link.stop();
      linkRef.current = null;
    };
  }, [camera.id, purpose]);

  useEffect(() => {
    if (active) linkRef.current?.start();
    else linkRef.current?.stop();
  }, [active, camera.id, purpose]);

  return { snapshot, retry: () => linkRef.current?.restart() };
}
