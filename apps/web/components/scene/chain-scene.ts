import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  EdgesGeometry,
  Group,
  Line,
  LineBasicMaterial,
  LineSegments,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { ease, type SceneModel, type StageInput } from './stage';

const GAP = 1.62;
const PLATE = { width: 1.16, height: 1.62, depth: 0.09 };
const SCAN_SPEED = 6;
const RAILS = [0.46, -0.46];
const COLORS = {
  idle: new Color('#3c5f66'),
  good: new Color('#2fd6a3'),
  bad: new Color('#ff5a4e'),
  after: new Color('#f2a93b'),
};

type PlateState = keyof typeof COLORS;

export interface ChainBlockInfo {
  /** Zero before the first verification: the plate then has no number. */
  seq: number;
  altered: boolean;
  /** The chain itself is broken here, so what follows proves nothing. */
  breaks: boolean;
}

/** Words written on the plates, in the reader's language. */
export interface ChainWords {
  good: string;
  bad: string;
  after: string;
}

interface Plate {
  info: ChainBlockInfo;
  root: Group;
  edge: LineBasicMaterial;
  face: MeshBasicMaterial;
  label: Mesh<PlaneGeometry, MeshBasicMaterial>;
  state: PlateState;
}

interface Rail {
  lines: Line<BufferGeometry, LineBasicMaterial>[];
  /** Index of the plate on its right side. */
  index: number;
  /** 1 is whole, 0 is cut. */
  whole: number;
}

/** Entry number and verdict, set like an engraved register plate. */
function labelTexture(seq: number, word: string, color: string): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 464;
  canvas.height = 648;
  const context = canvas.getContext('2d');
  if (context && seq) {
    context.fillStyle = '#8aa09f';
    context.font = '500 34px "IBM Plex Mono", Consolas, monospace';
    context.fillText('SHA-256', 44, 84);
    context.fillStyle = '#e6efee';
    context.font = '500 128px "IBM Plex Mono", Consolas, monospace';
    context.fillText(String(seq), 38, 262);
    context.fillStyle = color;
    context.fillRect(44, 520, 26, 26);
    context.font = '600 44px "Segoe UI", Tahoma, Arial, sans-serif';
    context.fillText(word, 90, 548, 330);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Sealed entries as linked plates. A light reads them and stops at a forgery. */
export class ChainScene implements SceneModel {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(30, 1, 0.1, 100);
  private readonly world = new Group();
  private readonly reader: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private plates: Plate[] = [];
  private rails: Rail[] = [];
  private scanning = false;
  /** Position of the light along the chain, in plates. */
  private beam = -1;
  private verdict = false;
  private distance = 12;
  private focus = 0;

  constructor(infos: ChainBlockInfo[], private readonly words: ChainWords) {
    this.reader = new Mesh(
      new PlaneGeometry(0.05, 2.5),
      new MeshBasicMaterial({ color: '#bff5e4', transparent: true, opacity: 0, side: DoubleSide }),
    );
    this.reader.rotation.y = 0.35;
    this.scene.add(this.world);
    this.build(infos);
  }

  /** Show other entries, back in their waiting state. */
  build(infos: ChainBlockInfo[]): void {
    this.world.clear();
    this.focus = 0;
    this.plates = infos.map((info, index) => this.createPlate(info, index, infos.length));
    this.rails = infos.slice(1).map((_, index) => this.createRail(index + 1));
    this.world.add(this.reader);
  }

  /** The light travels until the answer is known. */
  startScan(): void {
    this.scanning = true;
    this.verdict = false;
    this.beam = -1;
  }

  /** Read the chain once more and show the state of each entry. */
  reveal(infos: ChainBlockInfo[]): void {
    this.build(infos);
    this.scanning = false;
    this.verdict = true;
    this.beam = -1;
  }

  stopScan(): void {
    this.scanning = false;
  }

  pickables() {
    return this.plates.map(({ root }) => root);
  }

  topOf(seq: number): Vector3 | null {
    const plate = this.plates.find(({ info }) => info.seq === seq);
    if (!plate) return null;
    return plate.root.getWorldPosition(new Vector3()).add(new Vector3(0, PLATE.height / 2, 0));
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    const half = Math.tan(MathUtils.degToRad(this.camera.fov / 2));
    const width = Math.min(this.plates.length * GAP * 0.6, 7.4);
    this.distance = Math.max(width / (half * aspect), 1.75 / half);
    this.camera.updateProjectionMatrix();
  }

  update(delta: number, _elapsed: number, { pointer, yaw }: StageInput): void {
    const turn = MathUtils.clamp(yaw, -0.8, 0.8) + pointer.x * 0.08 - 0.17;
    this.world.rotation.y = ease(this.world.rotation.y, turn, 5, delta);
    this.advanceBeam(delta);
    let focus = 0;
    this.plates.forEach((plate, index) => {
      this.movePlate(plate, index, delta);
      if (plate.state === 'bad' && !focus) focus = this.homeOf(index);
    });
    for (const rail of this.rails) this.moveRail(rail, delta);
    this.focus = ease(this.focus, focus * 0.35, 3, delta);
    const near = focus || this.plates.some(({ state }) => state === 'bad') ? 0.92 : 1;
    const z = ease(this.camera.position.z || this.distance, this.distance * near, 3, delta);
    this.camera.position.set(this.focus, 0.7, z);
    this.camera.lookAt(this.focus, 0, 0);
  }

  private homeOf(index: number): number {
    return (index - (this.plates.length - 1) / 2) * GAP;
  }

  private advanceBeam(delta: number): void {
    const end = this.plates.length;
    if (this.scanning) {
      this.beam += delta * SCAN_SPEED;
      if (this.beam > end) this.beam = -1;
    } else if (this.verdict) {
      this.beam = Math.min(this.beam + delta * SCAN_SPEED, end);
    }
    const reading = (this.scanning || this.verdict) && this.beam > -0.8 && this.beam < end - 0.2;
    this.reader.material.opacity = ease(this.reader.material.opacity, reading ? 0.85 : 0, 12, delta);
    this.reader.position.set(this.homeOf(this.beam), 0, 0.2);
  }

  private createPlate(info: ChainBlockInfo, index: number, count: number): Plate {
    const root = new Group();
    root.position.x = (index - (count - 1) / 2) * GAP;
    if (info.seq) root.userData.pick = String(info.seq);
    const box = new BoxGeometry(PLATE.width, PLATE.height, PLATE.depth);
    const face = new MeshBasicMaterial({ color: '#0d1a1e' });
    const edge = new LineBasicMaterial({ color: COLORS.idle.clone() });
    const label = new Mesh(
      new PlaneGeometry(PLATE.width, PLATE.height),
      new MeshBasicMaterial({ map: labelTexture(info.seq, '', ''), transparent: true }),
    );
    label.position.z = PLATE.depth / 2 + 0.004;
    root.add(new Mesh(box, face), new LineSegments(new EdgesGeometry(box), edge), label);
    this.world.add(root);
    return { info, root, edge, face, label, state: 'idle' };
  }

  private createRail(index: number): Rail {
    const lines = RAILS.map(() => {
      const geometry = new BufferGeometry().setFromPoints([new Vector3(), new Vector3()]);
      const line = new Line(geometry, new LineBasicMaterial({ color: COLORS.idle.clone() }));
      line.frustumCulled = false;
      this.world.add(line);
      return line;
    });
    return { lines, index, whole: 1 };
  }

  private movePlate(plate: Plate, index: number, delta: number): void {
    if (this.verdict && plate.state === 'idle' && this.beam >= index) this.settle(plate, index);
    const { root, edge, face, state } = plate;
    const lit = Math.max(0, 1 - Math.abs(this.beam - index) * 1.4);
    edge.color.lerp(COLORS[state], 1 - Math.exp(-10 * delta));
    const forged = state === 'bad';
    face.color.lerp(new Color(forged ? '#2a0f0e' : '#0d1a1e'), 1 - Math.exp(-6 * delta));
    if (lit > 0 && !forged) face.color.lerp(new Color('#1c4a43'), lit * 0.5);
    root.position.z = ease(root.position.z, forged ? 0.95 : 0, 5, delta);
    root.rotation.y = ease(root.rotation.y, forged ? 0.3 : 0, 5, delta);
  }

  /** The light reaches a plate, once the answer is known. */
  private settle(plate: Plate, index: number): void {
    const broken = this.plates.slice(0, index).some(({ info }) => info.breaks);
    if (plate.info.altered) plate.state = 'bad';
    else plate.state = broken ? 'after' : 'good';
    const { state, label, info } = plate;
    const word = this.words[state];
    label.material.map?.dispose();
    label.material.map = labelTexture(info.seq, word, `#${COLORS[state].getHexString()}`);
    label.material.needsUpdate = true;
  }

  /** Rails join neighbouring plates and are cut on both sides of a forgery. */
  private moveRail(rail: Rail, delta: number): void {
    const left = this.plates[rail.index - 1];
    const right = this.plates[rail.index];
    if (!left || !right) return;
    const cut = left.state === 'bad' || right.state === 'bad';
    rail.whole = ease(rail.whole, cut ? 0.12 : 1, 7, delta);
    const reached = right.state !== 'idle' && left.state !== 'idle';
    const color = cut ? COLORS.bad : reached ? COLORS[right.state] : COLORS.idle;
    // The rest of a cut rail stays attached to the plate that is still valid.
    const fromLeft = left.state !== 'bad';
    const start = left.root.position.x + PLATE.width / 2;
    const end = right.root.position.x - PLATE.width / 2;
    const length = (end - start) * rail.whole;
    rail.lines.forEach((line, index) => {
      const y = RAILS[index] ?? 0;
      const position = line.geometry.getAttribute('position');
      position.setXYZ(0, fromLeft ? start : end - length, y, 0);
      position.setXYZ(1, fromLeft ? start + length : end, y, 0);
      position.needsUpdate = true;
      line.material.color.lerp(color, 1 - Math.exp(-10 * delta));
    });
  }
}
