import { config } from 'dotenv';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

config({ path: resolve(root, '.env') });

process.env.NODE_ENV ??= 'development';
process.env.PORT ??= '3001';
process.env.DATABASE_URL =
  process.env.DEMO_DATABASE_URL ??
  'postgresql://workforce:workforce@localhost:55432/workforce?schema=public';

createRequire(import.meta.url)(resolve(root, 'apps/api/dist/main.js'));
