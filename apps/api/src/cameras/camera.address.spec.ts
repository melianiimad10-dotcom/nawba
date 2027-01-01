import { randomBytes } from 'node:crypto';
import { normalizeCameraAddress, redactCredentials } from './camera.address';

describe('camera address', () => {
  it.each([
    'rtsp://192.168.1.20:554/stream1',
    'rtsp://viewer:p%40ss@10.1.2.3/ch0?subtype=1',
    'rtsps://172.16.4.5:322/live',
    'rtsp://[fd12:3456::7]:554/live',
  ])('accepts a private address: %s', (url) => {
    expect(normalizeCameraAddress(url)).toBe(url);
  });

  it.each([
    ['loopback', 'rtsp://127.0.0.1/x'],
    ['loopback in hexadecimal', 'rtsp://0x7f.0.0.1/x'],
    ['loopback in short form', 'rtsp://127.1/x'],
    ['loopback as one number', 'rtsp://2130706433/x'],
    ['IPv6 loopback', 'rtsp://[::1]/x'],
    ['mapped loopback', 'rtsp://[::ffff:127.0.0.1]/x'],
    ['unspecified address', 'rtsp://0.0.0.0/x'],
    ['cloud metadata', 'rtsp://169.254.169.254/latest'],
    ['IPv6 link-local', 'rtsp://[fe80::1]/x'],
    ['public address', 'rtsp://8.8.8.8/x'],
    ['multicast', 'rtsp://239.1.1.1/x'],
    ['compose service', 'rtsp://postgres:5432/x'],
    ['compose service', 'rtsp://api:3001/x'],
    ['name of the machine', 'rtsp://localhost/x'],
    ['public name', 'rtsp://127.0.0.1.nip.io/x'],
    ['host hidden behind credentials', 'rtsp://10.0.0.1@127.0.0.1/x'],
    ['backslash', 'rtsp://10.0.0.1\\@127.0.0.1/x'],
    ['unencoded #', 'rtsp://a:b#c@10.0.0.1/x'],
    ['viewer-controlled text', 'rtsp://10.0.0.1/$MTX_QUERY'],
    ['another protocol', 'http://10.0.0.1/x'],
  ])('refuses %s: %s', (_reason, url) => {
    expect(() => normalizeCameraAddress(url)).toThrow(/Camera|Special/);
  });

  it('never repeats the address in an error', () => {
    const secret = randomBytes(12).toString('hex');
    let message = '';
    try {
      normalizeCameraAddress(`rtsp://admin:${secret}@example.com/x`);
    } catch (error) {
      message = JSON.stringify(error) + String(error);
    }
    expect(message).toContain('private network');
    expect(message).not.toContain(secret);
  });

  it('hides credentials in a text', () => {
    expect(redactCredentials('dial rtsp://admin:a@b@10.0.0.9:554/x failed')).toBe(
      'dial rtsp://***@10.0.0.9:554/x failed',
    );
    expect(redactCredentials('at http://nawba:key@api:3001/')).toBe('at http://***@api:3001/');
  });
});
