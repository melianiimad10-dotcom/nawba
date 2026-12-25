'use client';

import { useEffect } from 'react';

const TILT = '.kpi, .ui-stat-card, .card-grid > .card, .dashboard-approval-card';
const PRESS = '.ui-button, .button, .nav-link';

/** Tell the stylesheet where the pointer is inside an element. */
function track(element: HTMLElement, event: PointerEvent): void {
  const box = element.getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width;
  const y = (event.clientY - box.top) / box.height;
  element.style.setProperty('--at-x', `${(x * 100).toFixed(1)}%`);
  element.style.setProperty('--at-y', `${(y * 100).toFixed(1)}%`);
  // The card leans toward the pointer around the axis perpendicular to it.
  element.style.setProperty('--lean-x', (0.5 - y).toFixed(3));
  element.style.setProperty('--lean-y', (x - 0.5).toFixed(3));
  element.style.setProperty('--lean', `${(Math.hypot(x - 0.5, y - 0.5) * 15).toFixed(2)}deg`);
}

/** One set of listeners that makes cards lean and buttons answer a press. */
export function LiveTouch() {
  useEffect(() => {
    const listeners = new AbortController();
    const { signal } = listeners;
    const find = (event: PointerEvent, selector: string) =>
      event.target instanceof Element
        ? event.target.closest<HTMLElement>(selector)
        : null;
    document.addEventListener(
      'pointermove',
      (event) => {
        if (event.pointerType !== 'mouse') return;
        const card = find(event, TILT);
        if (card) track(card, event);
      },
      { signal, passive: true },
    );
    document.addEventListener(
      'pointerdown',
      (event) => {
        const target = find(event, PRESS);
        if (!target) return;
        track(target, event);
        target.classList.remove('is-pressed');
        // Restart the animation when the same button is pressed twice.
        void target.offsetWidth;
        target.classList.add('is-pressed');
      },
      { signal, passive: true },
    );
    return () => listeners.abort();
  }, []);
  return null;
}
