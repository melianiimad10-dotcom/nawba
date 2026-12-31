import {
  fromBase64,
  fromHex,
  joinBytes,
  textBytes,
  toBase64,
  toHex,
} from './bytes';
import { isTreeHead, TREE_HEAD_FORMAT, type TreeHead } from './head';
import { sha256 } from './sha2';

/** Digits and capitals without I, L, O and U, which are easily confused. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const ROOT_CHARS = 22;
const CHECK_CHARS = 2;
const QR_PREFIX = 'nawba-witness-v1.';
/** Organization 16, size 4, time 8, root 32, key 32, signature 64. */
const QR_BYTES = 156;

/** First characters of bytes in base 32, five bits each. */
function base32(bytes: Uint8Array, length: number): string {
  const bits = Array.from(bytes, (byte) => byte.toString(2).padStart(8, '0'));
  const groups = bits.join('').match(/.{5}/g) ?? [];
  return groups
    .slice(0, length)
    .map((group) => ALPHABET[parseInt(group, 2)])
    .join('');
}

const checkChars = (size: number, root: string) =>
  base32(sha256(textBytes(`${size}-${root}`)), CHECK_CHARS);

/**
 * Code to read aloud: the number of entries, 110 bits of the root, and two
 * characters that catch a typing mistake. Example: 1284-7K2M-…
 */
export function comparisonCode(head: Pick<TreeHead, 'size' | 'root'>): string {
  const root = base32(fromHex(head.root), ROOT_CHARS);
  const groups = `${root}${checkChars(head.size, root)}`.match(/.{4}/g) ?? [];
  return [head.size, ...groups].join('-');
}

export type Comparison =
  | { kind: 'head'; head: TreeHead }
  | { kind: 'code'; size: number; code: string };

function parseTyped(text: string): Comparison | null {
  const [first, ...rest] = text.toUpperCase().trim().split(/[\s\-–·]+/);
  const chars = rest.join('').replace(/O/g, '0').replace(/[IL]/g, '1');
  const size = Number(first);
  if (!/^\d{1,10}$/.test(first) || chars.length !== ROOT_CHARS + CHECK_CHARS) {
    return null;
  }
  const root = chars.slice(0, ROOT_CHARS);
  if (checkChars(size, root) !== chars.slice(ROOT_CHARS)) return null;
  const code = [size, ...(chars.match(/.{4}/g) ?? [])].join('-');
  return { kind: 'code', size, code };
}

/** Whole signed head for a QR code, so the other phone can keep it as proof. */
export function headToQr(head: TreeHead): string {
  const numbers = new DataView(new ArrayBuffer(12));
  numbers.setUint32(0, head.size);
  numbers.setFloat64(4, Date.parse(head.issuedAt));
  const bytes = joinBytes(
    fromHex(head.organizationId.replace(/-/g, '')),
    new Uint8Array(numbers.buffer),
    fromHex(head.root),
    fromBase64(head.publicKey, 32) ?? new Uint8Array(),
    fromBase64(head.signature, 64) ?? new Uint8Array(),
  );
  return (
    QR_PREFIX + toBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_')
  );
}

function parseQr(text: string): Comparison | null {
  const encoded = text.slice(QR_PREFIX.length);
  const bytes = fromBase64(
    encoded.replace(/-/g, '+').replace(/_/g, '/'),
    QR_BYTES,
  );
  if (!bytes) return null;
  const numbers = new DataView(bytes.buffer, 16, 12);
  const time = new Date(numbers.getFloat64(4));
  if (Number.isNaN(time.getTime())) return null;
  const head = {
    format: TREE_HEAD_FORMAT,
    organizationId: toHex(bytes.slice(0, 16)).replace(
      /^(.{8})(.{4})(.{4})(.{4})/,
      '$1-$2-$3-$4-',
    ),
    size: numbers.getUint32(0),
    root: toHex(bytes.slice(28, 60)),
    issuedAt: time.toISOString(),
    publicKey: toBase64(bytes.slice(60, 92)),
    signature: toBase64(bytes.slice(92)),
  };
  return isTreeHead(head) ? { kind: 'head', head } : null;
}

/** Read a scanned QR code or a typed code; null when it is mistyped. */
export function parseComparison(text: string): Comparison | null {
  const value = text.trim();
  return value.startsWith(QR_PREFIX) ? parseQr(value) : parseTyped(value);
}
