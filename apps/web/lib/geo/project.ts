import { ALGERIA_OUTLINE } from './algeria';

/** Map units per degree of latitude, and the point shown at the origin. */
const SCALE = 0.62;
const CENTRE = { longitude: 2.6, latitude: 32.6 };
const SQUEEZE = Math.cos((30 * Math.PI) / 180);

export interface MapPoint {
  x: number;
  z: number;
}

/** Flat map position: x goes east, z goes south. */
export function projectToMap(longitude: number, latitude: number): MapPoint {
  return {
    x: (longitude - CENTRE.longitude) * SQUEEZE * SCALE,
    z: (CENTRE.latitude - latitude) * SCALE,
  };
}

/** Even-odd test against the national outline. */
export function isInsideAlgeria(longitude: number, latitude: number): boolean {
  let inside = false;
  let previous = ALGERIA_OUTLINE[ALGERIA_OUTLINE.length - 1] ?? [0, 0];
  for (const point of ALGERIA_OUTLINE) {
    const [x1, y1] = point;
    const [x2, y2] = previous;
    const crosses =
      y1 > latitude !== y2 > latitude &&
      longitude < ((x2 - x1) * (latitude - y1)) / (y2 - y1) + x1;
    if (crosses) inside = !inside;
    previous = point;
  }
  return inside;
}
