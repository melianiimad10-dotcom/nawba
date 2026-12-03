import 'dotenv/config';
import { verifyRateLimit } from './lib/rate-limit.mjs';

const apiUrl = (process.env.API_URL ?? 'http://localhost:3101')
  .replace(/\/+$/, '')
  .replace(/\/api$/i, '');
await verifyRateLimit(apiUrl);
