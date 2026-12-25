/*
 * SHA-2 in plain JavaScript (FIPS 180-4). Browsers remove crypto.subtle from
 * http:// pages of a local network, where many companies would run Nawba.
 * Only public data is hashed, so timing does not matter.
 */

const WORD = 64n;
const MASK = (1n << WORD) - 1n;

function firstPrimes(count: number): bigint[] {
  const primes: number[] = [];
  for (let n = 2; primes.length < count; n += 1) {
    if (primes.every((prime) => n % prime !== 0)) primes.push(n);
  }
  return primes.map(BigInt);
}

/** First 64 fractional bits of the square or cube root of a prime. */
function rootFraction(prime: bigint, power: bigint): bigint {
  const target = prime << (WORD * power);
  let root = 0n;
  for (let bit = 1n << 70n; bit > 0n; bit >>= 1n) {
    if ((root + bit) ** power <= target) root += bit;
  }
  return root & MASK;
}

const PRIMES = firstPrimes(80);
const K512 = PRIMES.map((prime) => rootFraction(prime, 3n));
const H512 = PRIMES.slice(0, 8).map((prime) => rootFraction(prime, 2n));
/** SHA-256 uses the first half of the same constants. */
const K256 = Int32Array.from(K512.slice(0, 64), (k) => Number(k >> 32n) | 0);
const H256 = Int32Array.from(H512, (h) => Number(h >> 32n) | 0);

/** Append the 0x80 marker, zeros, and the length in bits. */
function pad(message: Uint8Array, block: number): DataView {
  const lengthBytes = block / 8;
  const total = Math.ceil((message.length + 1 + lengthBytes) / block) * block;
  const padded = new Uint8Array(total);
  padded.set(message);
  padded[message.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(total - 8, Math.floor(message.length / 2 ** 29));
  view.setUint32(total - 4, (message.length * 8) >>> 0);
  return view;
}

const rotate = (x: number, n: number) => (x >>> n) | (x << (32 - n));

function expand256(view: DataView, start: number, words: Int32Array): void {
  for (let i = 0; i < 16; i += 1) words[i] = view.getInt32(start + i * 4);
  for (let i = 16; i < 64; i += 1) {
    const a = words[i - 15];
    const b = words[i - 2];
    const small0 = rotate(a, 7) ^ rotate(a, 18) ^ (a >>> 3);
    const small1 = rotate(b, 17) ^ rotate(b, 19) ^ (b >>> 10);
    words[i] = words[i - 16] + small0 + words[i - 7] + small1;
  }
}

/** SHA-256 digest of bytes. */
export function sha256(message: Uint8Array): Uint8Array {
  const view = pad(message, 64);
  const state = H256.slice();
  const words = new Int32Array(64);
  for (let start = 0; start < view.byteLength; start += 64) {
    expand256(view, start, words);
    let [a, b, c, d, e, f, g, h] = state;
    for (let i = 0; i < 64; i += 1) {
      const big1 = rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25);
      const t1 = (h + big1 + ((e & f) ^ (~e & g)) + K256[i] + words[i]) | 0;
      const big0 = rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22);
      const t2 = (big0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) | 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) | 0;
    }
    [a, b, c, d, e, f, g, h].forEach((value, i) => {
      state[i] += value;
    });
  }
  const digest = new DataView(new ArrayBuffer(32));
  state.forEach((value, i) => digest.setInt32(i * 4, value));
  return new Uint8Array(digest.buffer);
}

const rotate64 = (x: bigint, n: bigint) =>
  (x >> n) | ((x << (WORD - n)) & MASK);

function expand512(view: DataView, start: number): bigint[] {
  const words = Array.from({ length: 16 }, (_, i) =>
    view.getBigUint64(start + i * 8),
  );
  for (let i = 16; i < 80; i += 1) {
    const a = words[i - 15];
    const b = words[i - 2];
    const small0 = rotate64(a, 1n) ^ rotate64(a, 8n) ^ (a >> 7n);
    const small1 = rotate64(b, 19n) ^ rotate64(b, 61n) ^ (b >> 6n);
    words.push((words[i - 16] + small0 + words[i - 7] + small1) & MASK);
  }
  return words;
}

/** SHA-512 digest of bytes; used by Ed25519 on short messages only. */
export function sha512(message: Uint8Array): Uint8Array {
  const view = pad(message, 128);
  let state = H512;
  for (let start = 0; start < view.byteLength; start += 128) {
    const words = expand512(view, start);
    let [a, b, c, d, e, f, g, h] = state;
    for (let i = 0; i < 80; i += 1) {
      const big1 = rotate64(e, 14n) ^ rotate64(e, 18n) ^ rotate64(e, 41n);
      const t1 = h + big1 + ((e & f) ^ (~e & MASK & g)) + K512[i] + words[i];
      const big0 = rotate64(a, 28n) ^ rotate64(a, 34n) ^ rotate64(a, 39n);
      const t2 = big0 + ((a & b) ^ (a & c) ^ (b & c));
      [h, g, f, e] = [g, f, e, (d + t1) & MASK];
      [d, c, b, a] = [c, b, a, (t1 + t2) & MASK];
    }
    const next = [a, b, c, d, e, f, g, h];
    state = state.map((value, i) => (value + next[i]) & MASK);
  }
  const digest = new DataView(new ArrayBuffer(64));
  state.forEach((value, i) => digest.setBigUint64(i * 8, value));
  return new Uint8Array(digest.buffer);
}
