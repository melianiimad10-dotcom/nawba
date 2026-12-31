import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  GridHelper,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LineBasicMaterial,
  LineLoop,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector3,
  Vector4,
} from 'three';
import { LabelAtlas } from '@/lib/wall-labels';
import type { WallState } from '@/lib/wall';
import { fitDistance, HEADER, layoutWall, PLATE, TILT, type WallLayout } from '@/lib/wall-layout';
import type { SceneModel, StageInput } from './stage';

const FIELD_OF_VIEW = 30;
const MARGIN = 1.07;
/** A small group is not brought closer than this. */
const NEAREST = { width: 7, depth: 3.4 };
const MAX_WAVES = 8;
const WAVE_SECONDS = 2.2;
/** A step this long means the scene is still: every movement is finished. */
const STILL_STEP = 1;

/** Face, edge (0 to 255), height and light of a plate. */
const LOOKS: Record<WallState, { face: number[]; edge: number[]; lift: number; glow: number }> = {
  present: { face: [13, 84, 65], edge: [47, 214, 163], lift: 0.26, glow: 1 },
  late: { face: [96, 62, 14], edge: [242, 169, 59], lift: 0.26, glow: 1 },
  extra: { face: [14, 48, 62], edge: [90, 169, 230], lift: 0.26, glow: 0.7 },
  missing: { face: [20, 13, 15], edge: [255, 90, 78], lift: 0, glow: 0.4 },
  waiting: { face: [13, 23, 26], edge: [74, 104, 111], lift: 0, glow: 0 },
  off: { face: [9, 16, 19], edge: [35, 54, 60], lift: 0, glow: 0 },
};

export interface ScenePerson {
  id: string;
  label: string;
  detail: string;
  state: WallState;
}

export interface SceneBlock {
  key: string;
  people: ScenePerson[];
}

/** Shared by the plates and by the light they throw on the floor. */
const PLACEMENT = `
  attribute vec3 aPlace;
  attribute vec4 aFace;
  attribute vec4 aEdge;
  attribute vec2 aCell;
  uniform float uTime;
  uniform vec4 uWaves[${MAX_WAVES}];
  varying vec2 vUv;
  varying vec3 vFace;
  varying vec4 vEdge;
  varying float vWave;
  float waveAt(vec3 place) {
    float light = 0.0;
    for (int i = 0; i < ${MAX_WAVES}; i++) {
      float age = (uTime - uWaves[i].z) / ${WAVE_SECONDS.toFixed(1)};
      if (age < 0.0 || age > 1.0 || abs(uWaves[i].w - place.z) > 0.5) continue;
      float gap = distance(place.xy, uWaves[i].xy) - age * 14.0;
      light += exp(-gap * gap * 1.6) * (1.0 - age);
    }
    return min(light, 1.2);
  }
`;
const PLATE_VERTEX = `
  ${PLACEMENT}
  varying float vTop;
  varying vec2 vCell;
  void main() {
    vUv = uv;
    vCell = aCell;
    vFace = aFace.rgb;
    vEdge = aEdge;
    vTop = step(0.5, normal.y);
    vWave = waveAt(aPlace);
    vec3 at = position + vec3(aPlace.x, aFace.a + 0.05 + vWave * 0.1, aPlace.y);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
  }
`;
const PLATE_FRAGMENT = `
  uniform sampler2D uLabels;
  uniform vec2 uGrid;
  varying vec2 vUv;
  varying vec3 vFace;
  varying vec4 vEdge;
  varying float vWave;
  varying float vTop;
  varying vec2 vCell;
  void main() {
    vec2 inside = min(vUv, 1.0 - vUv) * vec2(${PLATE.width.toFixed(2)}, ${PLATE.depth.toFixed(2)});
    float border = min(inside.x, inside.y);
    float line = 1.0 - smoothstep(0.018, 0.018 + fwidth(border), border);
    vec2 cell = vec2(vCell.x + vUv.x, vCell.y + 1.0 - vUv.y) / uGrid;
    vec4 text = texture2D(uLabels, vec2(cell.x, 1.0 - cell.y));
    vec3 name = mix(vec3(0.54, 0.63, 0.62), vec3(0.96, 0.99, 0.98), smoothstep(0.0, 0.3, vEdge.a));
    vec3 detail = mix(vEdge.rgb, name, 0.45);
    vec3 top = mix(vFace * (0.8 + 0.4 * vUv.y), vEdge.rgb, line);
    top = mix(mix(top, name, text.r), detail, text.g);
    vec3 side = vEdge.rgb * (0.35 + 0.65 * vEdge.a);
    vec3 colour = mix(side, top, vTop) + vWave * vec3(0.08, 0.36, 0.28);
    gl_FragColor = vec4(colour, 1.0);
  }
`;
const GLOW_VERTEX = `
  ${PLACEMENT}
  void main() {
    vUv = uv;
    vFace = aFace.rgb;
    vEdge = aEdge;
    vWave = waveAt(aPlace);
    vec3 at = vec3(position.x + aPlace.x, 0.012, position.z + aPlace.y);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
  }
`;
const GLOW_FRAGMENT = `
  varying vec2 vUv;
  varying vec4 vEdge;
  varying float vWave;
  void main() {
    vec2 fade = smoothstep(0.0, 0.42, min(vUv, 1.0 - vUv));
    float light = fade.x * fade.y * (vEdge.a * 0.42 + vWave * 0.4);
    gl_FragColor = vec4(vEdge.rgb, light);
  }
`;

const shapeOf = (blocks: SceneBlock[]) =>
  JSON.stringify(blocks.map(({ key, people }) => [key, people.map(({ id }) => id)]));

function instanced(base: BufferGeometry, count: number, data: Record<string, InstancedBufferAttribute>) {
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex(base.getIndex());
  for (const name of ['position', 'normal', 'uv']) geometry.setAttribute(name, base.getAttribute(name));
  for (const [name, attribute] of Object.entries(data)) geometry.setAttribute(name, attribute);
  geometry.instanceCount = count;
  return geometry;
}

/** Everything that depends on who is listed; rebuilt when the list changes. */
interface Built {
  root: Group;
  layout: WallLayout;
  atlas: LabelAtlas;
  face: InstancedBufferAttribute;
  edge: InstancedBufferAttribute;
  /** Values the plates move to: face and height, then edge and light. */
  goals: { face: Float32Array; edge: Float32Array };
  panels: Mesh[];
  index: Map<string, { block: number; plate: number }>;
}

/** People as luminous plates, one block per group, fed by the roll call. */
export class WallScene implements SceneModel {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 1, 400);
  private readonly waves = Array.from({ length: MAX_WAVES }, () => new Vector4(0, 0, -99, -1));
  private readonly uniforms = { uTime: { value: 0 }, uWaves: { value: this.waves } };
  private built: Built | null = null;
  private blocks: SceneBlock[] = [];
  private shape = '';
  private focused: string | null = null;
  private nextWave = 0;
  private moving = true;
  private readonly centre = new Vector3();
  private readonly goal = new Vector3();
  private distance = 0;
  private reach = 30;

  constructor(
    blocks: SceneBlock[],
    private readonly options: { aspect: number; rtl: boolean; font: string },
  ) {
    const floor = new GridHelper(120, 120, '#0e1b1f', '#0e1b1f');
    floor.position.y = -0.04;
    this.scene.add(floor);
    this.camera.aspect = options.aspect;
    this.setBlocks(blocks);
  }

  /** Update everybody. Plates move to their new height and colour. */
  setBlocks(blocks: SceneBlock[]): void {
    this.blocks = blocks;
    const shape = shapeOf(blocks);
    if (!this.built || shape !== this.shape) {
      this.shape = shape;
      this.build();
    }
    const { goals, atlas } = this.built!;
    blocks.flatMap(({ people }) => people).forEach(({ label, detail, state }, index) => {
      const { face, edge, lift, glow } = LOOKS[state];
      goals.face.set([...face.map((value) => value / 255), lift], index * 4);
      goals.edge.set([...edge.map((value) => value / 255), glow], index * 4);
      atlas.set(index, label, detail);
    });
    this.moving = true;
  }

  /** Send a wave through the block of a person who has just arrived. */
  pulse(id: string): void {
    const at = this.built?.index.get(id);
    const plate = at && this.built?.layout.blocks[at.block]?.plates[at.plate];
    if (!plate) return;
    this.waves[this.nextWave]?.set(plate.x, plate.z, this.uniforms.uTime.value, at.block);
    this.nextWave = (this.nextWave + 1) % MAX_WAVES;
  }

  /** Move the view to one group, or back to everybody. */
  focus(key: string | null): void {
    this.focused = key;
    this.aim();
  }

  /** Both ends of the band that carries the name of a group. */
  headerOf(key: string): [Vector3, Vector3] | null {
    const block = this.built?.layout.blocks[this.blocks.findIndex((one) => one.key === key)];
    if (!block) return null;
    const z = block.z - block.depth / 2 + HEADER * 0.38;
    return [new Vector3(block.x - block.width / 2, 0, z), new Vector3(block.x + block.width / 2, 0, z)];
  }

  pickables() {
    return this.built?.panels ?? [];
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.aim();
  }

  update(delta: number, elapsed: number, { pointer, yaw }: StageInput): void {
    if (delta > STILL_STEP) for (const wave of this.waves) wave.z = -99;
    this.uniforms.uTime.value = elapsed;
    if (this.moving) this.movePlates(1 - Math.exp(-3.4 * delta));
    const approach = 1 - Math.exp(-2.2 * delta);
    this.centre.lerp(this.goal, approach);
    this.distance = this.distance ? MathUtils.lerp(this.distance, this.reach, approach) : this.reach;
    const drift = Math.sin(elapsed * 0.09) * 0.07;
    const angle = MathUtils.clamp(yaw, -0.7, 0.7) + drift + pointer.x * 0.03;
    const tilt = TILT + Math.sin(elapsed * 0.06) * 0.025 - pointer.y * 0.02;
    this.camera.position.set(
      this.centre.x + Math.sin(angle) * Math.cos(tilt) * this.distance,
      Math.sin(tilt) * this.distance,
      this.centre.z + Math.cos(angle) * Math.cos(tilt) * this.distance,
    );
    this.camera.lookAt(this.centre);
  }

  private aim(): void {
    const { layout } = this.built ?? {};
    if (!layout) return;
    const block = layout.blocks[this.blocks.findIndex(({ key }) => key === this.focused)];
    const { width, depth } = block ?? layout;
    this.goal.set(block?.x ?? 0, 0, block?.z ?? 0);
    this.reach =
      MARGIN *
      fitDistance(
        Math.max(width, NEAREST.width),
        Math.max(depth, NEAREST.depth),
        FIELD_OF_VIEW,
        this.camera.aspect,
      );
  }

  private movePlates(approach: number): void {
    if (!this.built) return;
    const { face, edge, goals } = this.built;
    let gap = 0;
    for (const [attribute, target] of [[face, goals.face], [edge, goals.edge]] as const) {
      const values = attribute.array;
      for (let i = 0; i < target.length; i += 1) {
        const step = (target[i]! - values[i]!) * approach;
        values[i]! += step;
        gap = Math.max(gap, Math.abs(target[i]! - values[i]!));
      }
      attribute.needsUpdate = true;
    }
    this.moving = gap > 0.002;
  }

  private build(): void {
    this.clear();
    const { aspect, rtl, font } = this.options;
    const layout = layoutWall(this.blocks.map(({ people }) => people.length), aspect, rtl);
    const count = this.blocks.reduce((sum, { people }) => sum + people.length, 0);
    const atlas = new LabelAtlas(count, font);
    const { columns, rows } = atlas.grid;
    const place = new InstancedBufferAttribute(new Float32Array(count * 3), 3);
    const cell = new InstancedBufferAttribute(new Float32Array(count * 2), 2);
    const face = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
    const edge = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
    const index: Built['index'] = new Map();
    layout.blocks.forEach(({ plates }, block) => {
      plates.forEach(({ x, z }, plate) => {
        const id = this.blocks[block]!.people[plate]!.id;
        place.setXYZ(index.size, x, z, block);
        cell.setXY(index.size, index.size % columns, Math.floor(index.size / columns));
        index.set(id, { block, plate });
      });
    });
    const data = { aPlace: place, aCell: cell, aFace: face, aEdge: edge };
    const uniforms = {
      ...this.uniforms,
      uLabels: { value: atlas.texture },
      uGrid: { value: { x: columns, y: rows } },
    };
    const root = new Group();
    const panels = layout.blocks.map((block, at) => buildPanel(block, this.blocks[at]!.key));
    root.add(...panels, ...buildPlates(count, data, uniforms));
    this.scene.add(root);
    const goals = { face: new Float32Array(count * 4), edge: new Float32Array(count * 4) };
    this.built = { root, layout, atlas, face, edge, goals, panels, index };
    this.aim();
  }

  /** Free a former list. The stage frees the last one through `dispose` events. */
  private clear(): void {
    this.built?.root.traverse((object) => {
      const { geometry, material } = object as Partial<Mesh>;
      geometry?.dispose();
      for (const one of [material ?? []].flat()) one.dispose();
    });
    this.built?.root.removeFromParent();
    this.built = null;
  }
}

/** Dark floor of a group with a thin outline; it is also what a click selects. */
function buildPanel({ x, z, width, depth }: WallLayout['blocks'][number], key: string): Mesh {
  const panel = new Mesh(
    new PlaneGeometry(width, depth).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ color: '#0b1417' }),
  );
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(
    ([right, front]) => new Vector3((right! * width) / 2, 0.004, (front! * depth) / 2),
  );
  panel.add(
    new LineLoop(
      new BufferGeometry().setFromPoints(corners),
      new LineBasicMaterial({ color: '#2c444b' }),
    ),
  );
  panel.position.set(x, 0, z);
  panel.userData.pick = key;
  return panel;
}

function buildPlates(
  count: number,
  data: Record<string, InstancedBufferAttribute>,
  uniforms: ShaderMaterial['uniforms'],
): Mesh[] {
  const plateMaterial = new ShaderMaterial({
    uniforms,
    vertexShader: PLATE_VERTEX,
    fragmentShader: PLATE_FRAGMENT,
  });
  // The stage only knows geometries and materials: the image goes with its material.
  plateMaterial.addEventListener('dispose', () => uniforms.uLabels?.value.dispose());
  const plates = new Mesh(
    instanced(new BoxGeometry(PLATE.width, PLATE.thickness, PLATE.depth), count, data),
    plateMaterial,
  );
  const glow = new Mesh(
    instanced(new PlaneGeometry(1.7, 1.15).rotateX(-Math.PI / 2), count, data),
    new ShaderMaterial({
      uniforms,
      vertexShader: GLOW_VERTEX,
      fragmentShader: GLOW_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    }),
  );
  for (const mesh of [plates, glow]) mesh.frustumCulled = false;
  return [plates, glow];
}
