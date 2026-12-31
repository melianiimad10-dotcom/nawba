
/* Receipt verification in plain JavaScript. crypto.subtle is missing on
   http:// LAN pages, so SHA-2 and Ed25519 are written here with BigInt.
   They only handle public data, so timing does not matter. Tested against
   node:crypto in apps/api/src/ledger/ledger.standalone.spec.ts. */
'use strict';
globalThis.NawbaVerifier = (() => {
  // ---- SHA-256 and SHA-512 (FIPS 180-4) ----
  const PRIMES = [];
  for (let n = 2; PRIMES.length < 80; n += 1) {
    if (PRIMES.every((p) => n % p !== 0)) PRIMES.push(n);
  }

  /** Largest x with x^power <= value. */
  function integerRoot(value, power) {
    let root = 0n;
    for (let bit = 1n << 80n; bit > 0n; bit >>= 1n) {
      if ((root + bit) ** power <= value) root += bit;
    }
    return root;
  }

  /** Constants are the fractional bits of roots of the first primes. */
  function sha2Variant(bits, rounds, rotations) {
    const mask = (1n << bits) - 1n;
    const fraction = (prime, power) =>
      integerRoot(BigInt(prime) << (bits * power), power) & mask;
    return {
      bits,
      mask,
      rotations,
      k: PRIMES.slice(0, rounds).map((prime) => fraction(prime, 3n)),
      h: PRIMES.slice(0, 8).map((prime) => fraction(prime, 2n)),
    };
  }
  const SHA256 = sha2Variant(32n, 64, [
    [2n, 13n, 22n],
    [6n, 11n, 25n],
    [7n, 18n, 3n],
    [17n, 19n, 10n],
  ]);
  const SHA512 = sha2Variant(64n, 80, [
    [28n, 34n, 39n],
    [14n, 18n, 41n],
    [1n, 8n, 7n],
    [19n, 61n, 6n],
  ]);

  function readBigEndian(bytes, start, length) {
    let value = 0n;
    for (let i = 0; i < length; i += 1)
      value = (value << 8n) | BigInt(bytes[start + i]);
    return value;
  }

  function compress(state, words, variant) {
    const {
      bits,
      mask,
      rotations: [big0, big1, small0, small1],
      k,
    } = variant;
    const rotate = (x, n) => (x >> n) | ((x << (bits - n)) & mask);
    const big = (x, [a, b, c]) =>
      rotate(x, a) ^ rotate(x, b) ^ rotate(x, c);
    const small = (x, [a, b, shift]) =>
      rotate(x, a) ^ rotate(x, b) ^ (x >> shift);
    for (let i = 16; i < k.length; i += 1) {
      words[i] =
        (small(words[i - 2], small1) +
          words[i - 7] +
          small(words[i - 15], small0) +
          words[i - 16]) &
        mask;
    }
    let [a, b, c, d, e, f, g, h] = state;
    for (let i = 0; i < k.length; i += 1) {
      const t1 =
        h + big(e, big1) + ((e & f) ^ (~e & mask & g)) + k[i] + words[i];
      const t2 = big(a, big0) + ((a & b) ^ (a & c) ^ (b & c));
      [h, g, f, e, d, c, b, a] = [
        g,
        f,
        e,
        (d + t1) & mask,
        c,
        b,
        a,
        (t1 + t2) & mask,
      ];
    }
    return [a, b, c, d, e, f, g, h].map((x, i) => (x + state[i]) & mask);
  }

  function sha2(message, variant) {
    const word = Number(variant.bits) / 8;
    const block = word * 16;
    const total =
      Math.ceil((message.length + 1 + word * 2) / block) * block;
    const padded = new Uint8Array(total);
    padded.set(message);
    padded[message.length] = 0x80;
    new DataView(padded.buffer).setUint32(total - 4, message.length * 8);
    let state = variant.h;
    for (let start = 0; start < total; start += block) {
      const words = Array.from({ length: 16 }, (_, i) =>
        readBigEndian(padded, start + i * word, word),
      );
      state = compress(state, words, variant);
    }
    return state
      .map((x) => x.toString(16).padStart(word * 2, '0'))
      .join('');
  }

  const utf8 = (text) => new TextEncoder().encode(text);
  const fromHex = (hex) =>
    Uint8Array.from(hex.match(/../g), (pair) => parseInt(pair, 16));
  const sha256Hex = (bytes) => sha2(bytes, SHA256);
  const sha512Hex = (bytes) => sha2(bytes, SHA512);

  // ---- Ed25519 verification (RFC 8032) ----
  const P = (1n << 255n) - 19n;
  const L = (1n << 252n) + 27742317777372353535851937790883648493n;
  const mod = (x) => ((x % P) + P) % P;
  function power(base, exponent) {
    let result = 1n;
    let factor = mod(base);
    for (let e = exponent; e > 0n; e >>= 1n) {
      if (e & 1n) result = mod(result * factor);
      factor = mod(factor * factor);
    }
    return result;
  }
  const inverse = (x) => power(x, P - 2n);
  const D = mod(-121665n * inverse(121666n));
  const SQRT_MINUS_1 = power(2n, (P - 1n) / 4n);
  const littleEndian = (bytes) =>
    readBigEndian(Uint8Array.from(bytes).reverse(), 0, bytes.length);

  /** Read a compressed point as [X, Y, Z, T], or null if it is not one. */
  function decodePoint(bytes) {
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

  function add([x1, y1, z1, t1], [x2, y2, z2, t2]) {
    const a = mod((y1 - x1) * (y2 - x2));
    const b = mod((y1 + x1) * (y2 + x2));
    const c = mod(2n * D * t1 * t2);
    const d = mod(2n * z1 * z2);
    const [e, f, g, h] = [b - a, d - c, d + c, b + a];
    return [mod(e * f), mod(g * h), mod(f * g), mod(e * h)];
  }

  function multiply(point, scalar) {
    let result = [0n, 1n, 1n, 0n];
    let factor = point;
    for (let s = scalar; s > 0n; s >>= 1n) {
      if (s & 1n) result = add(result, factor);
      factor = add(factor, factor);
    }
    return result;
  }
  const BASE = decodePoint(fromHex('58' + '66'.repeat(31)));

  function verifyEd25519(message, signature, publicKey) {
    if (signature.length !== 64 || publicKey.length !== 32) return false;
    const r = signature.slice(0, 32);
    const s = littleEndian(signature.slice(32));
    const key = decodePoint(publicKey);
    if (s >= L || !key) return false;
    const hashed = sha512Hex(
      Uint8Array.from([...r, ...publicKey, ...message]),
    );
    const k = littleEndian(fromHex(hashed)) % L;
    const negative = [mod(-key[0]), key[1], key[2], mod(-key[3])];
    const [x, y, z] = add(multiply(BASE, s), multiply(negative, k));
    const scale = inverse(z);
    const encoded = mod(y * scale) | ((mod(x * scale) & 1n) << 255n);
    return encoded === littleEndian(r);
  }

  // ---- Receipts ----
  const FIELDS = [
    'format',
    'organizationId',
    'seq',
    'eventId',
    'employeeId',
    'branchId',
    'type',
    'source',
    'occurredAt',
    'createdAt',
    'createdByUserId',
    'deviceId',
    'reason',
  ];

  /** Decode strict base64 of an exact length, or return null. */
  function decodeBase64(text, length) {
    if (typeof text !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(text))
      return null;
    try {
      const binary = atob(text);
      if (binary.length !== length || btoa(binary) !== text) return null;
      return Uint8Array.from(binary, (char) => char.charCodeAt(0));
    } catch {
      return null;
    }
  }

  function parseReceipt(text) {
    let receipt;
    try {
      receipt = JSON.parse(text);
    } catch {
      return null;
    }
    const hash = /^[0-9a-f]{64}$/;
    if (
      !receipt ||
      receipt.format !== 'nawba-receipt-v1' ||
      typeof receipt.payload !== 'string' ||
      !hash.test(receipt.prevHash) ||
      !hash.test(receipt.hash)
    )
      return null;
    const lines = receipt.payload.split('\n');
    if (lines.length !== FIELDS.length || lines[0] !== 'nawba-ledger-v1')
      return null;
    const signature = decodeBase64(receipt.signature, 64);
    const publicKey = decodeBase64(receipt.publicKey, 32);
    if (!signature || !publicKey) return null;
    const fields = Object.fromEntries(
      FIELDS.map((name, i) => [name, lines[i]]),
    );
    return { receipt, fields, signature, publicKey };
  }

  /**
   * Statuses: malformed, bad_hash, bad_signature, bad_trusted_key, other_key,
   * unconfirmed (consistent, but nobody vouched for the key), valid.
   */
  function checkReceipt(text, trustedKey) {
    const parsed = parseReceipt(text);
    if (!parsed) return { status: 'malformed' };
    const { receipt, fields, signature, publicKey } = parsed;
    const done = (status) => ({
      status,
      fields,
      publicKey: receipt.publicKey,
      hash: receipt.hash,
    });
    if (
      sha256Hex(utf8(`${receipt.prevHash}\n${receipt.payload}`)) !==
      receipt.hash
    )
      return done('bad_hash');
    if (
      !verifyEd25519(
        utf8(`${receipt.format}\n${receipt.hash}`),
        signature,
        publicKey,
      )
    )
      return done('bad_signature');
    const trusted = trustedKey.trim();
    if (!trusted) return done('unconfirmed');
    if (!decodeBase64(trusted, 32)) return done('bad_trusted_key');
    return done(trusted === receipt.publicKey ? 'valid' : 'other_key');
  }

  return { sha256Hex, sha512Hex, verifyEd25519, checkReceipt };
})();
