import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const envPath = new URL('../.env', import.meta.url);
const source = readFileSync(envPath, 'utf8');
const secret = randomBytes(48).toString('base64url');
const next = source.replace(
  /^JWT_SECRET=.*$/m,
  `JWT_SECRET="${secret}"`,
);

if (next === source) {
  throw new Error('JWT_SECRET line not found in .env');
}

writeFileSync(envPath, next, 'utf8');
process.stdout.write(
  'JWT_SECRET rotated. Restart the API and sign in again.\n',
);
