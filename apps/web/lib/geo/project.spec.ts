import { isInsideAlgeria, projectToMap } from './project';
import { WILAYAS, wilayaAt } from './wilayas';

describe('map of Algeria', () => {
  it('places every wilaya seat inside the border, or on the coast beside it', () => {
    const outside = WILAYAS.filter(
      ([, , , latitude, longitude]) =>
        ![0, -0.12].some((shift) => isInsideAlgeria(longitude, latitude + shift)),
    );
    expect(outside).toEqual([]);
    expect(WILAYAS.map(([code]) => code)).toEqual(Array.from({ length: 58 }, (_, i) => i + 1));
  });

  it('keeps foreign cities outside', () => {
    const cities = [[10.18, 36.8], [-6.84, 34.02], [2.35, 48.86], [2.1, 13.5]] as const;
    expect(cities.some(([longitude, latitude]) => isInsideAlgeria(longitude, latitude))).toBe(false);
  });

  it('puts east on the right and north at the top', () => {
    const oran = projectToMap(-0.63, 35.7);
    const annaba = projectToMap(7.76, 36.9);
    expect(annaba.x).toBeGreaterThan(oran.x);
    expect(annaba.z).toBeLessThan(oran.z);
  });

  it('recognizes a stored position', () => {
    expect(wilayaAt(36.7538, 3.0588)).toBe(16);
    expect(wilayaAt(48.85, 2.35)).toBeNull();
    expect(wilayaAt(null, null)).toBeNull();
  });
});
