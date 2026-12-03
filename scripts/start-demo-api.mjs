import { config } from 'dotenv';
import { requireEnv } from './lib/environment.mjs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

config({ path: resolve(root, '.env') });

process.env.NODE_ENV ??= 'development';
process.env.PORT ??= '3001';
process.env.DATABASE_URL = requireEnv('DEMO_DATABASE_URL');

createRequire(import.meta.url)(resolve(root, 'apps/api/dist/main.js'));
