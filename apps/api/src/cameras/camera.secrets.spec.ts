import { Logger } from '@nestjs/common';
import { CameraSecrets } from './camera.secrets';
import {
  ACCESS_ID,
  CAMERA_ID,
  configOf,
  randomSecret,
  testSecrets,
} from './cameras.test-helpers';

const URL = 'rtsp://viewer:word@192.168.1.20/live';

describe('CameraSecrets', () => {
  const { secrets, internal } = testSecrets();

  it('encrypts an address differently each time and reads it back', () => {
    const [first, second] = [1, 2].map(() =>
      secrets.encryptUrl(CAMERA_ID, URL),
    );
    expect(first).not.toBe(second);
    expect(Buffer.from(first.slice(3), 'base64url').toString()).not.toContain(
      'viewer',
    );
    expect(secrets.decryptUrl(CAMERA_ID, first)).toBe(URL);
  });

  it('refuses an altered, moved, or foreign address without showing it', () => {
    const sealed = secrets.encryptUrl(CAMERA_ID, URL);
    const bytes = Buffer.from(sealed.slice(3), 'base64url');
    bytes[bytes.length - 1] ^= 1;
    const altered = `v1.${bytes.toString('base64url')}`;
    const other = testSecrets().secrets;
    for (const read of [
      () => secrets.decryptUrl(CAMERA_ID, altered),
      () => secrets.decryptUrl(ACCESS_ID, sealed),
      () => other.decryptUrl(CAMERA_ID, sealed),
      () => secrets.decryptUrl(CAMERA_ID, ''),
    ]) {
      expect(read).toThrow('Camera address cannot be read');
    }
  });

  it('names paths so that they cannot be guessed from the camera id', () => {
    const path = secrets.pathFor(CAMERA_ID);
    expect(path).toMatch(/^cam-[0-9a-f]{40}$/);
    expect(secrets.pathFor(CAMERA_ID)).toBe(path);
    expect(secrets.pathFor(ACCESS_ID)).not.toBe(path);
    expect(testSecrets().secrets.pathFor(CAMERA_ID)).not.toBe(path);
  });

  it('starts without configuration, and stays unavailable', () => {
    const empty = new CameraSecrets(configOf({}));
    expect(empty.ready).toBe(false);
    expect(empty.isInternalSecret('')).toBe(false);
    expect(empty.isInternalSecret(undefined)).toBe(false);
    expect(() => empty.pathFor(CAMERA_ID)).toThrow('not configured');
  });

  it('treats a short key as no key, and says so', () => {
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const short = randomSecret().slice(0, 10);
    const weak = new CameraSecrets(
      configOf({ CAMERA_SECRET_KEY: short, MEDIA_INTERNAL_SECRET: internal }),
    );
    expect(weak.ready).toBe(false);
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0])).not.toContain(short);
    error.mockRestore();
  });

  it('recognizes only the exact internal secret', () => {
    expect(secrets.isInternalSecret(internal)).toBe(true);
    expect(secrets.isInternalSecret(`${internal}x`)).toBe(false);
    expect(secrets.isInternalSecret(null)).toBe(false);
  });
});
