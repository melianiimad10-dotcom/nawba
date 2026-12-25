import { fromHex, joinBytes, toHex } from './bytes';
import { sha512 } from './sha2';

/* Ed25519 verification (RFC 8032) on public data, without any dependency. */

type Point = [x: bigint, y: bigint, z: bigint, t: bigint];

const P = (1n << 255n) - 19n;
const ORDER = (1n << 252n) + 27742317777372353535851937790883648493n;
const mod = (x: bigint) => ((x % P) + P) % P;

function power(base: bigint, exponent: bigint): bigint {
  let result = 1n;
  let factor = mod(base);
  for (let rest = exponent; rest > 0n; rest >>= 1n) {
    if (rest & 1n) result = mod(result * factor);
    factor = mod(factor * factor);
  }
  return result;
}

const inverse = (x: bigint) => power(x, P - 2n);
const D = mod(-121665n * inverse(121666n));
const SQRT_MINUS_1 = power(2n, (P - 1n) / 4n);

/** Copied with `from`: `slice` of a Node Buffer would share its memory. */
const littleEndian = (bytes: Uint8Array) =>
  BigInt(`0x${toHex(Uint8Array.from(bytes).reverse())}`);

/** Read a compressed point, or null when the bytes are not one. */
function decodePoint(bytes: Uint8Array): Point | null {
  const encoded = littleEndian(bytes);
  const sign = encoded >> 255n;
  const y = encoded & ((1n << 255n) - 1n);
  if (y >= P) return null;
  const square = mod((y * y - 1n) * inverse(D * y * y + 1n));
  let x = power(square, (P + 3n) / 8n);
  if (mod(x * x) !== square) x = mod(x * SQRT_MINUS_1);
  if (mod(x * x) !== square || (x === 0n && sign === 1n)) return null;
  if ((x & 1n) !== sign) x = P - x;
  return [x, y, 1n, mod(x * y)];
}

function add([x1, y1, z1, t1]: Point, [x2, y2, z2, t2]: Point): Point {
  const a = mod((y1 - x1) * (y2 - x2));
  const b = mod((y1 + x1) * (y2 + x2));
  const c = mod(2n * D * t1 * t2);
  const d = mod(2n * z1 * z2);
  const [e, f, g, h] = [b - a, d - c, d + c, b + a];
  return [mod(e * f), mod(g * h), mod(f * g), mod(e * h)];
}

function multiply(point: Point, scalar: bigint): Point {
  let result: Point = [0n, 1n, 1n, 0n];
  let factor = point;
  for (let rest = scalar; rest > 0n; rest >>= 1n) {
    if (rest & 1n) result = add(result, factor);
    factor = add(factor, factor);
  }
  return result;
}

const BASE = decodePoint(fromHex(`58${'66'.repeat(31)}`)) as Point;

/** True when the 64-byte signature of the message matches the 32-byte key. */
export function verifyEd25519(
  message: Uint8Array,
  signature: Uint8Array,
  publicKey: Uint8Array,
): boolean {
  if (signature.length !== 64 || publicKey.length !== 32) return false;
  const r = signature.slice(0, 32);
  const s = littleEndian(signature.slice(32));
  const key = decodePoint(publicKey);
  if (s >= ORDER || !key) return false;
  const challenge =
    littleEndian(sha512(joinBytes(r, publicKey, message))) % ORDER;
  const negative: Point = [mod(-key[0]), key[1], key[2], mod(-key[3])];
  const [x, y, z] = add(multiply(BASE, s), multiply(negative, challenge));
  const scale = inverse(z);
  const encoded = mod(y * scale) | ((mod(x * scale) & 1n) << 255n);
  return encoded === littleEndian(r);
}
