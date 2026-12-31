import { canOpenFeature } from './access';
import { FEATURES, type FeatureId } from './index';

function feature(id: FeatureId) {
  const found = FEATURES.find((item) => item.id === id);
  if (found === undefined) throw new Error(`Unknown feature ${id}`);
  return found;
}

describe('canOpenFeature', () => {
  const employee = ['employee'];
  const admin = ['company_admin'];

  it('opens the camera register for an employee who only has /cameras/register', () => {
    const reachable = ['/me', '/cameras/register'];
    expect(canOpenFeature(feature('cameraRegister'), employee, reachable, [])).toBe(true);
  });

  it('never opens the parent or a sibling page from a child route alone', () => {
    const reachable = ['/cameras/register'];
    const everyone = ['company_admin', 'branch_manager', 'employee'];
    expect(canOpenFeature(feature('cameraWall'), everyone, reachable, [])).toBe(false);
    expect(canOpenFeature(feature('cameraSetup'), everyone, reachable, [])).toBe(false);
  });

  it('lets an admin with the /cameras section open its subpages', () => {
    const reachable = ['/cameras'];
    expect(canOpenFeature(feature('cameraWall'), admin, reachable, [])).toBe(true);
    expect(canOpenFeature(feature('cameraSetup'), admin, reachable, [])).toBe(true);
    expect(canOpenFeature(feature('cameraRegister'), admin, reachable, [])).toBe(true);
  });

  it('hides a feature whose section is unused, even if reachable', () => {
    const reachable = ['/cameras', '/cameras/register', '/roll-call'];
    expect(canOpenFeature(feature('cameraRegister'), employee, reachable, ['/cameras'])).toBe(false);
    expect(canOpenFeature(feature('cameraWall'), admin, reachable, ['/cameras'])).toBe(false);
    expect(canOpenFeature(feature('rollCall'), admin, reachable, ['/roll-call'])).toBe(false);
    expect(canOpenFeature(feature('rollCall'), admin, reachable, ['/cameras'])).toBe(true);
  });

  it('refuses a role that is not allowed, even when the route is reachable', () => {
    const reachable = ['/cameras', '/cameras/manage'];
    expect(canOpenFeature(feature('cameraSetup'), employee, reachable, [])).toBe(false);
    expect(canOpenFeature(feature('cameraWall'), ['accountant'], reachable, [])).toBe(false);
  });

  it('refuses a feature without a page', () => {
    expect(canOpenFeature(feature('box'), ['super_admin'], ['/', '/system'], [])).toBe(false);
  });
});
