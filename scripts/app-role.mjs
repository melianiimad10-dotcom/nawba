/**
 * Gives the API its own database account. It owns no table, so even a hijacked
 * API can neither switch off the protections nor rewrite the sealed registers.
 *
 *   DATABASE_URL=<owner> APP_DB_PASSWORD=<secret> node scripts/app-role.mjs
 */
import { PrismaClient } from '@prisma/client';

const ROLE = 'nawba_app';
/** Rows the API may add but never change. */
const APPEND_ONLY = [
  'attendance_events',
  'attendance_ledger',
  'audit_logs',
  'payroll_revisions',
  'employee_file_views',
  'alert_reviews',
  'punch_devices',
];
const MIN_PASSWORD_LENGTH = 32;

const password = process.env.APP_DB_PASSWORD ?? '';
if (!/^[0-9a-f]+$/.test(password) || password.length < MIN_PASSWORD_LENGTH) {
  throw new Error('APP_DB_PASSWORD must be a long hexadecimal secret.');
}

const prisma = new PrismaClient();
try {
  const [{ exists }] = await prisma.$queryRaw`
    SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = ${ROLE}) AS exists`;
  const attributes = 'LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION';
  await prisma.$transaction([
    prisma.$executeRawUnsafe(
      `${exists ? 'ALTER' : 'CREATE'} ROLE ${ROLE} ${attributes} PASSWORD '${password}'`,
    ),
    prisma.$executeRawUnsafe(`GRANT USAGE ON SCHEMA public TO ${ROLE}`),
    prisma.$executeRawUnsafe(
      `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${ROLE}`,
    ),
    prisma.$executeRawUnsafe(
      `GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${ROLE}`,
    ),
    prisma.$executeRawUnsafe(
      `REVOKE UPDATE, DELETE ON ${APPEND_ONLY.join(', ')} FROM ${ROLE}`,
    ),
    prisma.$executeRawUnsafe(`REVOKE DELETE ON camera_accesses FROM ${ROLE}`),
    prisma.$executeRawUnsafe(`REVOKE ALL ON _prisma_migrations FROM ${ROLE}`),
  ]);
  process.stdout.write('The API uses a limited database account.\n');
} finally {
  await prisma.$disconnect();
}
