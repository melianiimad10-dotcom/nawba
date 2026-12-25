'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { Pause, Play } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { Locale } from '@/lib/i18n/locales';
import type { PickPoint, SceneModel, Stage } from './stage';
import './scene.css';

const STORAGE_KEY = 'nawba-motion';
const CHANGE_EVENT = 'nawba-motion-change';
const LABELS: Record<Locale, { pause: string; play: string }> = {
  ar: { pause: 'إيقاف الحركة', play: 'تشغيل الحركة' },
  fr: { pause: 'Arrêter l’animation', play: 'Lancer l’animation' },
  en: { pause: 'Pause motion', play: 'Play motion' },
};

/** The person's own choice wins over the system preference. */
function readPaused(): boolean {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(STORAGE_KEY);
  } catch {
    // Storage can be blocked; the system preference still applies.
  }
  if (stored) return stored === 'off';
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function subscribe(listener: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, listener);
  return () => window.removeEventListener(CHANGE_EVENT, listener);
}

/** Shared pause state of every 3D scene. */
export function useMotionPaused() {
  const paused = useSyncExternalStore(subscribe, readPaused, () => true);
  const toggle = useCallback(() => {
    try {
      localStorage.setItem(STORAGE_KEY, readPaused() ? 'on' : 'off');
    } catch {
      return;
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);
  return { paused, toggle };
}

export interface LiveScene<Model extends SceneModel> {
  model: Model;
  stage: Stage;
}

export interface LiveCanvasProps<Model extends SceneModel> {
  /** Loads the scene code on demand, with the size it will have. */
  load(canvas: HTMLCanvasElement): Promise<Model>;
  label: string;
  locale: Locale;
  className?: string;
  onReady?(scene: LiveScene<Model> | null): void;
  /** The browser cannot draw 3D; the scene is not shown. */
  onUnavailable?(): void;
  onHover?(point: PickPoint | null): void;
  onPick?(key: string): void;
  onFrame?(scene: LiveScene<Model>): void;
  /** Shown over the scene. */
  children?: ReactNode;
}

/**
 * Canvas for a decorative or illustrative 3D scene. The same information must
 * exist as text next to it: without WebGL the component simply disappears.
 */
export function LiveCanvas<Model extends SceneModel>(props: LiveCanvasProps<Model>) {
  const { label, locale, className, children } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<LiveScene<Model> | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const { paused, toggle } = useMotionPaused();
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    async function start(target: HTMLCanvasElement) {
      const [model, { Stage: StageClass }] = await Promise.all([
        latest.current.load(target),
        import('./stage'),
      ]);
      if (disposed) return;
      const stage = new StageClass(target, model, {
        onHover: (point) => latest.current.onHover?.(point),
        onPick: (key) => latest.current.onPick?.(key),
        onFrame: (drawn) => latest.current.onFrame?.({ model, stage: drawn }),
      });
      sceneRef.current = { model, stage };
      stage.setPaused(pausedRef.current);
      latest.current.onReady?.(sceneRef.current);
      setState('ready');
    }
    start(canvas).catch(() => {
      if (disposed) return;
      setState('failed');
      latest.current.onUnavailable?.();
    });
    return () => {
      disposed = true;
      latest.current.onReady?.(null);
      sceneRef.current?.stage.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => sceneRef.current?.stage.setPaused(paused), [paused]);

  if (state === 'failed') return null;
  const text = LABELS[locale];
  return (
    <div className={cn('live-scene', className)} data-state={state}>
      <canvas ref={canvasRef} role="img" aria-label={label} />
      {children}
      <button
        type="button"
        className="live-scene-toggle"
        onClick={toggle}
        aria-label={paused ? text.play : text.pause}
        title={paused ? text.play : text.pause}
      >
        {paused ? <Play size={15} /> : <Pause size={15} />}
      </button>
    </div>
  );
}
