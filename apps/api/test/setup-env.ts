import { randomBytes } from 'node:crypto';

// Test-only fallback. The runtime .env still requires a strong secret;
// tests generate a fresh one so they never depend on a local credential.
if (
  !process.env.JWT_SECRET ||
  process.env.JWT_SECRET.length < 32
) {
  process.env.JWT_SECRET = randomBytes(32).toString('base64url');
}
