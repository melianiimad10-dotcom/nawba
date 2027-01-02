import {
  AdditiveBlending,
  BufferGeometry,
  CylinderGeometry,
  Color,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  Line,
  LineBasicMaterial,
  LineLoop,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Points,
  QuadraticBezierCurve3,
  RingGeometry,
  Scene,
  ShaderMaterial,
  Shape,
  Vector3,
  Vector4,
} from 'three';
import { ALGERIA_OUTLINE } from '@/lib/geo/algeria';
import { isInsideAlgeria, projectToMap } from '@/lib/geo/project';
import { WAVE_SECONDS, WAVE_SLOTS as MAX_WAVES } from '@/lib/replay-waves';
import { ease, type SceneModel, type StageInput } from './stage';

/** Resting view: the north, where most people live, in the upper half. */
const HOME = new Vector3(0.1, 0, 0.35);
const DOT_STEP = 0.17;
/** Third value of a wave: its colour in the shader. */
const WAVE_TINTS = { in: 0, late: 1, out: 2 };
/** Tallest column, and the staff that reaches it unless a day sets its own. */
const COLUMN = 1.35;
const USUAL_CAPACITY = 27;
const TONES = { good: '#2fd6a3', warn: '#f2a93b', bad: '#ff5a4e', idle: '#5f7c80' };

export type SiteTone = keyof typeof TONES;

export interface MapSite {
  id: string;
  longitude: number;
  latitude: number;
  /** Share of the expected people who are on site, from 0 to 1. */
  ratio: number;
  onSite: number;
  tone: SiteTone;
}

interface Marker {
  site: MapSite;
  root: Group;
  beam: Mesh<CylinderGeometry, MeshBasicMaterial>;
  arc: Mesh<RingGeometry, MeshBasicMaterial>;
  track: Mesh<RingGeometry, MeshBasicMaterial>;
  height: number;
  ratio: number;
}

/** Dots of the territory. A wave crosses them when an event is recorded. */
const DOT_VERTEX = `
  uniform float uTime;
  uniform float uPixel;
  uniform vec4 uWaves[${MAX_WAVES}];
  varying float vLight;
  varying vec3 vTint;
  vec3 tintOf(float kind) {
    if (kind < 0.5) return vec3(0.18, 0.84, 0.64);
    return kind < 1.5 ? vec3(0.95, 0.66, 0.23) : vec3(0.35, 0.66, 0.9);
  }
  void main() {
    vec3 at = position;
    float light = 0.0;
    vec3 tint = vec3(0.0);
    for (int i = 0; i < ${MAX_WAVES}; i++) {
      float age = (uTime - uWaves[i].z) / ${WAVE_SECONDS.toFixed(1)};
      if (age < 0.0 || age > 1.0) continue;
      float gap = distance(at.xz, uWaves[i].xy) - age * 5.2;
      float hit = exp(-gap * gap * 10.0) * (1.0 - age);
      light += hit;
      tint += hit * tintOf(uWaves[i].w);
    }
    vTint = tint / max(light, 0.0001);
    light = min(light, 1.6);
    at.y += light * 0.09;
    vLight = light;
    vec4 view = modelViewMatrix * vec4(at, 1.0);
    gl_PointSize = uPixel * (0.036 + light * 0.034) / -view.z;
    gl_Position = projectionMatrix * view;
  }
`;
const DOT_FRAGMENT = `
  varying float vLight;
  varying vec3 vTint;
  void main() {
    if (length(gl_PointCoord - 0.5) > 0.5) discard;
    vec3 rest = vec3(0.27, 0.52, 0.53);
    gl_FragColor = vec4(mix(rest, vTint, clamp(vLight, 0.0, 1.0)), 0.62 + vLight * 0.38);
  }
`;

function buildDots(uniforms: ShaderMaterial['uniforms']): Points {
  const positions: number[] = [];
  for (let latitude = 18.9; latitude < 37.2; latitude += DOT_STEP) {
    for (let longitude = -8.8; longitude < 12.1; longitude += DOT_STEP * 1.15) {
      if (!isInsideAlgeria(longitude, latitude)) continue;
      const { x, z } = projectToMap(longitude, latitude);
      positions.push(x, 0.02, z);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  return new Points(
    geometry,
    new ShaderMaterial({
      uniforms,
      vertexShader: DOT_VERTEX,
      fragmentShader: DOT_FRAGMENT,
      transparent: true,
      depthWrite: false,
    }),
  );
}

/** The country as a dark plate with a lit border. */
function buildLand(): Group {
  const points = ALGERIA_OUTLINE.map(([longitude, latitude]) => projectToMap(longitude, latitude));
  const shape = new Shape();
  points.forEach(({ x, z }, index) => (index ? shape.lineTo(x, -z) : shape.moveTo(x, -z)));
  const plate = new Mesh(
    new ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: false }),
    [
      new MeshBasicMaterial({ color: '#0a1738' }),
      new MeshBasicMaterial({ color: '#14306b' }),
    ],
  );
  plate.rotation.x = -Math.PI / 2;
  plate.position.y = -0.17;
  const border = new BufferGeometry().setFromPoints(points.map(({ x, z }) => new Vector3(x, 0, z)));
  const group = new Group();
  group.add(plate, new LineLoop(border, new LineBasicMaterial({ color: '#6ea8ff' })));
  return group;
}

/** Longitudes and latitudes every five degrees, for scale. */
function buildGraticule(): Group {
  const group = new Group();
  const material = new LineBasicMaterial({ color: '#1b3468' });
  const add = (from: [number, number], to: [number, number]) => {
    const ends = [from, to].map(([longitude, latitude]) => {
      const { x, z } = projectToMap(longitude, latitude);
      return new Vector3(x, -0.18, z);
    });
    group.add(new Line(new BufferGeometry().setFromPoints(ends), material));
  };
  for (let longitude = -30; longitude <= 35; longitude += 5) add([longitude, 5], [longitude, 50]);
  for (let latitude = 5; latitude <= 50; latitude += 5) add([-30, latitude], [35, latitude]);
  return group;
}

const flat = (geometry: RingGeometry, color: string, opacity: number) => {
  const mesh = new Mesh(
    geometry,
    new MeshBasicMaterial({ color, transparent: true, opacity, side: DoubleSide, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.035;
  return mesh;
};

function disposeObject(root: Group): void {
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    for (const material of [object.material].flat()) material.dispose();
  });
}

const arcGeometry = (ratio: number) =>
  new RingGeometry(0.2, 0.245, 64, 1, Math.PI / 2, -Math.PI * 2 * MathUtils.clamp(ratio, 0.001, 1));

/** Branches of the company on the national map, fed by real attendance. */
export class MapScene implements SceneModel {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(32, 1, 0.1, 200);
  private readonly world = new Group();
  private readonly markers = new Map<string, Marker>();
  private readonly waves = Array.from({ length: MAX_WAVES }, () => new Vector4(0, 0, -99, 0));
  private readonly uniforms = {
    uTime: { value: 0 },
    uPixel: { value: 900 },
    uWaves: { value: this.waves },
  };
  private readonly network = new Group();
  private readonly networkMaterial = new LineBasicMaterial({
    color: '#5c98f2',
    transparent: true,
    opacity: 0.6,
  });
  private nextWave = 0;
  private capacity = USUAL_CAPACITY;
  private now = 0;
  private distance = 14;
  private readonly target = HOME.clone();
  private readonly centre = HOME.clone();
  private zoom = 1;
  private zoomTarget = 1;

  constructor(sites: MapSite[]) {
    this.scene.background = null;
    this.world.add(buildGraticule(), buildLand(), buildDots(this.uniforms));
    this.scene.add(this.world);
    this.setSites(sites);
  }

  /** Draw the network: every branch is linked to the first one. */
  private linkSites(): void {
    this.world.remove(this.network);
    this.network.traverse((line) => (line as Line).geometry?.dispose());
    this.network.clear();
    const [hub, ...others] = [...this.markers.values()].map(({ root }) => root.position);
    if (!hub) return;
    for (const end of others) {
      const top = hub.clone().lerp(end, 0.5).setY(0.25 + hub.distanceTo(end) * 0.28);
      const curve = new QuadraticBezierCurve3(hub.clone(), top, end.clone());
      const geometry = new BufferGeometry().setFromPoints(curve.getPoints(48));
      this.network.add(new Line(geometry, this.networkMaterial));
    }
    this.world.add(this.network);
  }

  /** Update the branches. Heights and arcs move to their new value. */
  setSites(sites: MapSite[]): void {
    const known = new Set(sites.map(({ id }) => id));
    const changed = sites.length !== this.markers.size || sites.some(({ id }) => !this.markers.has(id));
    for (const [id, marker] of this.markers) {
      if (known.has(id)) continue;
      this.world.remove(marker.root);
      disposeObject(marker.root);
      this.markers.delete(id);
    }
    for (const site of sites) {
      const marker = this.markers.get(site.id) ?? this.addMarker(site);
      marker.site = site;
      marker.beam.material.color.set(TONES[site.tone]);
      marker.arc.material.color.set(TONES[site.tone]);
    }
    if (changed) this.linkSites();
  }

  /** Staff that gives the tallest column; null for the usual scale. */
  setCapacity(people: number | null): void {
    this.capacity = Math.max(4, people ?? USUAL_CAPACITY);
  }

  /** Send a wave from a branch when one of its events is recorded. */
  pulse(siteId: string, kind: keyof typeof WAVE_TINTS = 'in'): void {
    const marker = this.markers.get(siteId);
    if (!marker) return;
    const { x, z } = marker.root.position;
    this.waves[this.nextWave]?.set(x, z, this.now, WAVE_TINTS[kind]);
    this.nextWave = (this.nextWave + 1) % MAX_WAVES;
  }

  /** A neutral wave at a place that is not a branch, for the sign-in page. */
  ripple(longitude: number, latitude: number): void {
    const { x, z } = projectToMap(longitude, latitude);
    this.waves[this.nextWave]?.set(x, z, this.now, 0);
    this.nextWave = (this.nextWave + 1) % MAX_WAVES;
  }

  /** Move the view to one branch, or back to the whole country. */
  focus(siteId: string | null): void {
    const marker = siteId ? this.markers.get(siteId) : undefined;
    this.zoomTarget = marker ? 0.5 : 1;
    if (marker) this.target.copy(marker.root.position);
    else this.target.copy(HOME);
  }

  anchorOf(siteId: string): Vector3 | null {
    const marker = this.markers.get(siteId);
    if (!marker) return null;
    return marker.root.getWorldPosition(new Vector3()).add(new Vector3(0, marker.height, 0));
  }

  pickables() {
    return [...this.markers.values()].map(({ root }) => root);
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    const half = Math.tan(MathUtils.degToRad(this.camera.fov / 2));
    this.distance = Math.max(5.2 / (half * aspect), 3.5 / half);
    this.camera.updateProjectionMatrix();
  }

  update(delta: number, elapsed: number, { pointer, yaw }: StageInput): void {
    this.now = elapsed;
    this.uniforms.uTime.value = elapsed;
    this.uniforms.uPixel.value = window.innerHeight * Math.min(devicePixelRatio, 1.75);
    this.zoom = ease(this.zoom, this.zoomTarget, 2.6, delta);
    this.centre.lerp(this.target, 1 - Math.exp(-2.6 * delta));
    const angle = MathUtils.clamp(yaw, -0.9, 0.9) + pointer.x * 0.05;
    const reach = this.distance * this.zoom;
    const tilt = 0.86 - pointer.y * 0.03;
    this.camera.position.set(
      this.centre.x + Math.sin(angle) * Math.cos(tilt) * reach,
      Math.sin(tilt) * reach,
      this.centre.z + Math.cos(angle) * Math.cos(tilt) * reach,
    );
    this.camera.lookAt(this.centre);
    for (const marker of this.markers.values()) this.moveMarker(marker, delta);
  }

  private addMarker(site: MapSite): Marker {
    const root = new Group();
    const { x, z } = projectToMap(site.longitude, site.latitude);
    root.position.set(x, 0, z);
    root.userData.pick = site.id;
    const geometry = new CylinderGeometry(0.026, 0.026, 1, 10, 1, true);
    geometry.translate(0, 0.5, 0);
    const beam = new Mesh(
      geometry,
      new MeshBasicMaterial({ color: TONES[site.tone], transparent: true, opacity: 0.95 }),
    );
    const halo = new Mesh(
      new CylinderGeometry(0.1, 0.1, 1, 20, 1, true).translate(0, 0.5, 0),
      new MeshBasicMaterial({
        color: new Color(TONES.good),
        transparent: true,
        opacity: 0.2,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    );
    beam.add(halo);
    const track = flat(new RingGeometry(0.2, 0.245, 64), '#2e4a86', 0.9);
    const arc = flat(arcGeometry(0), TONES[site.tone], 1);
    arc.position.y = 0.04;
    // A larger invisible target makes the thin beam easy to select.
    const target = new Mesh(
      new CylinderGeometry(0.28, 0.28, 1.4, 10).translate(0, 0.6, 0),
      new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
    );
    root.add(beam, track, arc, target);
    this.world.add(root);
    const marker = { site, root, beam, arc, track, height: 0.05, ratio: 0 };
    this.markers.set(site.id, marker);
    return marker;
  }

  private moveMarker(marker: Marker, delta: number): void {
    const { site, beam, arc } = marker;
    // The square root keeps small and large branches readable together.
    const share = Math.min(1, site.onSite / this.capacity);
    marker.height = ease(marker.height, 0.2 + Math.sqrt(share) * COLUMN, 4, delta);
    beam.scale.y = marker.height;
    const ratio = ease(marker.ratio, site.ratio, 4, delta);
    if (Math.abs(ratio - marker.ratio) < 0.002) return;
    marker.ratio = ratio;
    arc.geometry.dispose();
    arc.geometry = arcGeometry(ratio);
  }
}
