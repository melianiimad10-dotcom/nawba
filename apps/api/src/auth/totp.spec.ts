import { deviceName } from './device-name';
import {
  base32Decode,
  base32Encode,
  hashRecoveryCode,
  matchTotp,
  newRecoveryCodes,
  totpCode,
  totpStep,
} from './totp';

/** Secret and times published in RFC 6238, appendix B (last six digits). */
const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890'));

describe('TOTP', () => {
  it.each([
    [59, '287082'],
    [1_111_111_109, '081804'],
    [1_111_111_111, '050471'],
    [1_234_567_890, '005924'],
    [2_000_000_000, '279037'],
  ])('matches the RFC 6238 vector at %d s', (seconds, code) => {
    expect(totpCode(RFC_SECRET, totpStep(seconds * 1000))).toBe(code);
  });

  it('round-trips base32', () => {
    const data = Buffer.from('any length!');
    expect(base32Decode(base32Encode(data)).subarray(0, data.length)).toEqual(data);
  });

  it('accepts one step of drift and refuses more', () => {
    const now = 1_234_567_890_000;
    const step = totpStep(now);
    const at = (offset: number) =>
      matchTotp(RFC_SECRET, totpCode(RFC_SECRET, step + offset), 0, now);
    expect([at(-1), at(0), at(1)]).toEqual([step - 1, step, step + 1]);
    expect([at(-2), at(2)]).toEqual([undefined, undefined]);
  });

  it('refuses a code already used', () => {
    const now = 1_234_567_890_000;
    const step = totpStep(now);
    expect(matchTotp(RFC_SECRET, totpCode(RFC_SECRET, step), step, now)).toBeUndefined();
  });

  it('creates distinct recovery codes, read back in any case', () => {
    const codes = newRecoveryCodes();
    expect(new Set(codes).size).toBe(8);
    expect(codes[0]).toMatch(/^[A-Z2-7]{5}-[A-Z2-7]{5}$/);
    expect(hashRecoveryCode(codes[0].toLowerCase().replace('-', ' '))).toBe(
      hashRecoveryCode(codes[0]),
    );
  });
});

describe('deviceName', () => {
  it.each([
    ['Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36 Edg/130.0', 'Edge · Windows'],
    ['Mozilla/5.0 (Linux; Android 14) Chrome/130.0 Mobile Safari/537.36', 'Chrome · Android'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Safari/604.1', 'Safari · iOS'],
    [undefined, '-'],
  ])('summarizes %s', (agent, name) => {
    expect(deviceName(agent)).toBe(name);
  });
});
