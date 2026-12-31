'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { CameraDto } from '@nawba/shared';
import { arrange, wallCommand, type Layout } from './arrangement';

/** Full screen of one element. `supported` is false on iPhone. */
function useFullScreen() {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);
  const [supported, setSupported] = useState(false);
  useEffect(() => {
    setSupported(document.fullscreenEnabled === true);
    const update = () => setActive(document.fullscreenElement === ref.current);
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);
  const toggle = useCallback(() => {
    if (!document.fullscreenEnabled) return;
    const change = document.fullscreenElement
      ? document.exitFullscreen()
      : ref.current?.requestFullscreen();
    change?.catch(() => undefined);
  }, []);
  return { ref, active, supported, toggle };
}

/** Typing in a field must never move the wall. */
function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName))
  );
}

/** Filter, page, enlarged tile, full screen and keyboard of the wall. */
export function useWall(cameras: CameraDto[]) {
  const [branchId, setBranchId] = useState('');
  const [layout, setLayout] = useState<Layout>('auto');
  const [wantedPage, setPage] = useState(1);
  const [enlargedId, setEnlargedId] = useState<string | null>(null);
  const fullScreen = useFullScreen();
  const { toggle } = fullScreen;

  const filtered = branchId
    ? cameras.filter((camera) => camera.branchId === branchId)
    : cameras;
  const arrangement = arrange(filtered.length, layout, wantedPage);
  const shown = filtered.slice(arrangement.start, arrangement.end);
  const enlarged = shown.some(({ id }) => id === enlargedId) ? enlargedId : null;
  const shownRef = useRef(shown);
  shownRef.current = shown;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.repeat || isTyping(event.target)) return;
      if (document.querySelector('dialog[open]')) return;
      const command = wallCommand(event);
      if (!command) return;
      if (command.type === 'fullScreen') toggle();
      if (command.type === 'back') setEnlargedId(null);
      if (command.type === 'enlarge') {
        const camera = shownRef.current[command.index];
        if (camera) setEnlargedId(camera.id);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggle]);

  return {
    filtered,
    shown,
    arrangement,
    layout,
    branchId,
    enlarged,
    fullScreen,
    setPage,
    setEnlargedId,
    chooseBranch: (id: string) => {
      setBranchId(id);
      setPage(1);
    },
    chooseLayout: (next: Layout) => {
      setLayout(next);
      setPage(1);
      setEnlargedId(null);
    },
  };
}

export type Wall = ReturnType<typeof useWall>;
