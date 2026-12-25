import {
  PCFSoftShadowMap,
  Raycaster,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Object3D,
  type PerspectiveCamera,
  type Scene,
} from 'three';

const MAX_PIXEL_RATIO = 1.75;
/** A calm scene is drawn less often, to spare old computers and batteries. */
const CALM_FRAME_MS = 1000 / 32;
const ACTIVE_WINDOW_MS = 1600;
const DRAG_THRESHOLD_PX = 5;
/** Frames observed, and their mean duration, before the drawing is simplified. */
const SLOW_SAMPLE = 24;
const SLOW_FRAME_S = 1 / 24;
const SHADOW_EVERY = 3;

export interface StageInput {
  /** Pointer from -1 to 1 on both axes, relative to the canvas centre. */
  pointer: Vector2;
  /** Horizontal rotation requested by dragging, in radians. */
  yaw: number;
}

/** A 3D scene that knows how to move; the stage only draws it. */
export interface SceneModel {
  scene: Scene;
  camera: PerspectiveCamera;
  /** With a very large delta every movement must reach its end. */
  update(delta: number, elapsed: number, input: StageInput): void;
  resize(aspect: number): void;
  /** Objects that react to the pointer; `userData.pick` holds their key. */
  pickables?(): Object3D[];
}

export interface PickPoint {
  key: string;
  x: number;
  y: number;
}

export interface StageOptions {
  onHover?(point: PickPoint | null): void;
  onPick?(key: string): void;
  /** After each drawing, to keep HTML labels attached to the scene. */
  onFrame?(stage: Stage): void;
}

/** Release GPU memory held by a scene. */
function disposeScene(scene: Scene): void {
  scene.traverse((object) => {
    const mesh = object as Partial<{
      geometry: { dispose(): void };
      material: { dispose(): void } | { dispose(): void }[];
    }>;
    mesh.geometry?.dispose();
    for (const material of [mesh.material ?? []].flat()) material.dispose();
  });
}

/** Draws a model in a canvas, only while it is visible and not paused. */
export class Stage {
  private readonly renderer: WebGLRenderer;
  private readonly raycaster = new Raycaster();
  private readonly input: StageInput = { pointer: new Vector2(), yaw: 0 };
  private readonly target = new Vector2();
  private readonly listeners = new AbortController();
  private readonly resizeObserver: ResizeObserver;
  private readonly visibility: IntersectionObserver;
  private frame = 0;
  private last = 0;
  private elapsed = 0;
  private activeUntil = 0;
  private visible = true;
  private paused = false;
  private drag: { x: number; yaw: number; moved: boolean } | null = null;
  private hovered: string | null = null;
  private readonly pace = { frames: 0, seconds: 0 };
  private simplified = false;
  private frames = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly model: SceneModel,
    private readonly options: StageOptions = {},
  ) {
    this.renderer = new WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.visibility = new IntersectionObserver(([entry]) => {
      this.visible = entry?.isIntersecting ?? true;
      this.schedule();
    });
    this.visibility.observe(canvas);
    this.listen();
    this.resize();
  }

  /** Stop or resume the movement; the current state stays drawn. */
  setPaused(paused: boolean): void {
    this.paused = paused;
    this.refresh();
  }

  /** Draw soon at full rate, for example after the data changed. */
  refresh(): void {
    this.activeUntil = performance.now() + ACTIVE_WINDOW_MS;
    if (this.paused) this.drawStill();
    else this.schedule();
  }

  /** Pixel position of a world point inside the canvas. */
  project(point: Vector3): { x: number; y: number } {
    const at = point.clone().project(this.model.camera);
    return {
      x: ((at.x + 1) / 2) * this.canvas.clientWidth,
      y: ((1 - at.y) / 2) * this.canvas.clientHeight,
    };
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.listeners.abort();
    this.resizeObserver.disconnect();
    this.visibility.disconnect();
    disposeScene(this.model.scene);
    this.renderer.dispose();
  }

  private listen(): void {
    const { signal } = this.listeners;
    window.addEventListener('pointermove', (e) => this.onMove(e), { signal });
    window.addEventListener('pointerup', (e) => this.onUp(e), { signal });
    this.canvas.addEventListener('pointerdown', (e) => this.onDown(e), { signal });
    this.canvas.addEventListener('pointerleave', () => this.setHover(null), { signal });
    document.addEventListener('visibilitychange', () => this.schedule(), { signal });
  }

  private onDown(event: PointerEvent): void {
    this.drag = { x: event.clientX, yaw: this.input.yaw, moved: false };
    this.moveTarget(event);
  }

  private onMove(event: PointerEvent): void {
    this.moveTarget(event);
    if (this.drag) {
      const distance = event.clientX - this.drag.x;
      if (Math.abs(distance) > DRAG_THRESHOLD_PX) this.drag.moved = true;
      if (this.drag.moved) this.input.yaw = this.drag.yaw + distance * 0.006;
    } else if (event.target === this.canvas) {
      this.setHover(this.pick());
    }
    this.refresh();
  }

  private onUp(event: PointerEvent): void {
    const clicked = this.drag && !this.drag.moved && event.target === this.canvas;
    this.drag = null;
    if (!clicked) return;
    const key = this.pick();
    this.setHover(key);
    if (key) this.options.onPick?.(key);
    this.refresh();
  }

  private moveTarget(event: PointerEvent): void {
    const box = this.canvas.getBoundingClientRect();
    this.target.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
    if (this.paused) this.input.pointer.copy(this.target);
  }

  private pick(): string | null {
    const objects = this.model.pickables?.() ?? [];
    this.raycaster.setFromCamera(this.target, this.model.camera);
    const [hit] = this.raycaster.intersectObjects(objects, true);
    let object: Object3D | null = hit?.object ?? null;
    while (object && !object.userData.pick) object = object.parent;
    return (object?.userData.pick as string | undefined) ?? null;
  }

  private setHover(key: string | null): void {
    this.canvas.style.cursor = key ? 'pointer' : 'grab';
    if (!key && !this.hovered) return;
    this.hovered = key;
    const x = ((this.target.x + 1) / 2) * this.canvas.clientWidth;
    const y = ((1 - this.target.y) / 2) * this.canvas.clientHeight;
    this.options.onHover?.(key ? { key, x, y } : null);
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.simplified ? 1 : MAX_PIXEL_RATIO));
    this.renderer.setSize(width, height, false);
    this.model.resize(width / height);
    this.refresh();
  }

  private draw(): void {
    this.renderer.render(this.model.scene, this.model.camera);
    this.options.onFrame?.(this);
  }

  private drawStill(): void {
    this.model.update(60, this.elapsed, this.input);
    this.renderer.shadowMap.needsUpdate = true;
    this.draw();
  }

  /** On a slow computer, draw fewer pixels and refresh shadows less often. */
  private watchPace(delta: number): void {
    if (this.simplified) return;
    this.pace.frames += 1;
    this.pace.seconds += delta;
    if (this.pace.frames < SLOW_SAMPLE) return;
    if (this.pace.seconds / this.pace.frames > SLOW_FRAME_S) {
      this.simplified = true;
      this.renderer.shadowMap.autoUpdate = false;
      this.renderer.shadowMap.needsUpdate = true;
      this.resize();
    }
    this.pace.frames = 0;
    this.pace.seconds = 0;
  }

  private schedule(): void {
    if (this.frame || this.paused || !this.visible || document.hidden) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame((now) => this.tick(now));
  }

  private tick(now: number): void {
    this.frame = 0;
    if (this.paused || !this.visible || document.hidden) return;
    this.frame = requestAnimationFrame((next) => this.tick(next));
    if (now > this.activeUntil && now - this.last < CALM_FRAME_MS) return;
    const delta = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    if (now < this.activeUntil) this.watchPace(delta);
    this.frames += 1;
    if (this.simplified && this.frames % SHADOW_EVERY === 0) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.elapsed += delta;
    this.input.pointer.lerp(this.target, 1 - Math.exp(-delta * 6));
    this.model.update(delta, this.elapsed, this.input);
    this.draw();
  }
}

/** Frame-rate independent approach of a target value. */
export function ease(from: number, to: number, speed: number, delta: number) {
  return to + (from - to) * Math.exp(-speed * delta);
}
