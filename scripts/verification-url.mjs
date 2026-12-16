import 'dotenv/config';

// Probe paths already start with /api. Accept either form of the configured base.
export const API_URL = (
  process.env.API_URL ?? 'http://localhost:3001'
)
  .replace(/\/+$/, '')
  .replace(/\/api$/i, '');
