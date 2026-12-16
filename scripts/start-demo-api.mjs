import { config } from 'dotenv';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

config({ path: resolve(root, '.env') });

process.env.NODE_ENV ??= 'development';
process.env.PORT ??= '3001';

const demoDatabaseUrl = process.env.DEMO_DATABASE_URL;
if (!demoDatabaseUrl) {
  throw new Error(
    'DEMO_DATABASE_URL is required. Set it in .env or start the demo stack with scripts/start-demo.ps1.',
  );
}
process.env.DATABASE_URL = demoDatabaseUrl;

createRequire(import.meta.url)(resolve(root, 'apps/api/dist/main.js'));
