/**
 * One-off production bootstrap for Nawba.
 *
 * Creates the initial organization, first branch, the six application
 * roles, the eight permissions, and one super administrator. It does not
 * create demo employees or demo attendance data, and it never prints the
 * admin password or the database URL.
 *
 * Required environment:
 *   DATABASE_URL
 *   BOOTSTRAP_CONFIRM=YES
 *   BOOTSTRAP_ORGANIZATION_NAME
 *   BOOTSTRAP_BRANCH_NAME
 *   BOOTSTRAP_ADMIN_EMAIL
 *   BOOTSTRAP_ADMIN_PASSWORD       (12-128 characters; never committed)
 *   BOOTSTRAP_ADMIN_FULL_NAME
 *
 * Optional:
 *   BOOTSTRAP_ORGANIZATION_TIMEZONE  (default: Africa/Algiers)
 *   BOOTSTRAP_ORGANIZATION_LANGUAGE  (default: ar; allowed: ar, fr, en)
 *   BOOTSTRAP_BRANCH_ADDRESS
 *
 * Run only after `npx prisma migrate deploy` and after the owner has
 * approved the production bootstrap. Run once, then remove the
 * BOOTSTRAP_* variables from the service.
 */

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const { hash } = require('bcryptjs');

import { ROLE_NAMES } from '../packages/shared/src/role-names.ts';

import PERMISSIONS from './permissions.json' with { type: 'json' };

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is required.`);
  }
  return value;
}

function requiredRaw(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is required.`);
  }
  return value;
}

function optional(name, fallback) {
  const value = process.env[name]?.trim();
  return value || fallback;
}

function checkLength(value, name, min, max) {
  if (value.length < min || value.length > max) {
    throw new Error(`${name} must be ${min}-${max} characters.`);
  }
}

/** Reads and validates every BOOTSTRAP_* variable before touching the database. */
function readConfig() {
  if (process.env.BOOTSTRAP_CONFIRM !== 'YES') {
    throw new Error(
      'Refusing to run. Set BOOTSTRAP_CONFIRM=YES after owner approval.',
    );
  }

  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required.');
  }

  const config = {
    organizationName: required('BOOTSTRAP_ORGANIZATION_NAME'),
    timezone: optional('BOOTSTRAP_ORGANIZATION_TIMEZONE', 'Africa/Algiers'),
    language: optional('BOOTSTRAP_ORGANIZATION_LANGUAGE', 'ar'),
    branchName: required('BOOTSTRAP_BRANCH_NAME'),
    branchAddress: process.env.BOOTSTRAP_BRANCH_ADDRESS?.trim() || null,
    adminEmail: required('BOOTSTRAP_ADMIN_EMAIL').toLowerCase(),
    // Not trimmed: leading/trailing spaces are part of the password.
    adminPassword: requiredRaw('BOOTSTRAP_ADMIN_PASSWORD'),
    adminFullName: required('BOOTSTRAP_ADMIN_FULL_NAME'),
  };

  validateConfig(config);
  return config;
}

function validateConfig(config) {
  checkLength(config.organizationName, 'BOOTSTRAP_ORGANIZATION_NAME', 2, 120);
  checkLength(config.branchName, 'BOOTSTRAP_BRANCH_NAME', 2, 120);
  checkLength(config.adminFullName, 'BOOTSTRAP_ADMIN_FULL_NAME', 2, 160);

  if (config.branchAddress && config.branchAddress.length > 255) {
    throw new Error('BOOTSTRAP_BRANCH_ADDRESS must be at most 255 characters.');
  }

  if (config.adminPassword.length < 12 || config.adminPassword.length > 128) {
    throw new Error('BOOTSTRAP_ADMIN_PASSWORD must be 12-128 characters.');
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.adminEmail)) {
    throw new Error('BOOTSTRAP_ADMIN_EMAIL is not a valid email address.');
  }

  if (!['ar', 'fr', 'en'].includes(config.language)) {
    throw new Error(
      'BOOTSTRAP_ORGANIZATION_LANGUAGE must be one of: ar, fr, en.',
    );
  }

  try {
    new Intl.DateTimeFormat('en', { timeZone: config.timezone });
  } catch {
    throw new Error(
      'BOOTSTRAP_ORGANIZATION_TIMEZONE is not a valid IANA timezone.',
    );
  }
}

/**
 * Finds the organization by name or creates it. Names are not unique in the
 * schema, so a duplicate is reported instead of guessing which one to use.
 */
async function ensureOrganization(tx, config) {
  const organizations = await tx.organization.findMany({
    where: { name: config.organizationName },
    orderBy: { createdAt: 'asc' },
    take: 2,
  });

  if (organizations.length > 1) {
    throw new Error(
      'Multiple organizations share this name; resolve the duplicate manually.',
    );
  }

  return (
    organizations[0] ??
    tx.organization.create({
      data: {
        name: config.organizationName,
        timezone: config.timezone,
        language: config.language,
      },
    })
  );
}

async function ensureBranch(tx, organizationId, config) {
  const existing = await tx.branch.findFirst({
    where: { organizationId, name: config.branchName },
  });
  if (existing) return existing;

  return tx.branch.create({
    data: {
      organizationId,
      name: config.branchName,
      address: config.branchAddress,
    },
  });
}

/** Upserts the six application roles and returns the super_admin role id. */
async function ensureRoles(tx, organizationId) {
  const roles = new Map();

  for (const name of ROLE_NAMES) {
    const role = await tx.role.upsert({
      where: { organizationId_name: { organizationId, name } },
      update: {},
      create: { organizationId, name, description: `${name} role` },
    });
    roles.set(name, role.id);
  }

  const superAdminRoleId = roles.get('super_admin');
  if (!superAdminRoleId) {
    throw new Error('super_admin role was not created.');
  }
  return superAdminRoleId;
}

/** Upserts the permission catalog and grants all of it to super_admin. */
async function grantAllPermissions(tx, roleId) {
  for (const [code, description] of PERMISSIONS) {
    const permission = await tx.permission.upsert({
      where: { code },
      update: {},
      create: { code, description },
    });

    const link = { roleId, permissionId: permission.id };
    await tx.rolePermission.upsert({
      where: { roleId_permissionId: link },
      update: {},
      create: link,
    });
  }
}

/**
 * Creates the admin user, or reuses an existing active one in the same
 * organization. An existing user's password is never changed here.
 */
async function ensureAdminUser(tx, organizationId, config, passwordHash) {
  const user = await tx.user.findUnique({
    where: { email: config.adminEmail },
  });

  if (!user) {
    const createdUser = await tx.user.create({
      data: {
        organizationId,
        email: config.adminEmail,
        passwordHash,
        fullName: config.adminFullName,
        status: 'active',
        passwordChangedAt: new Date(),
      },
    });
    return { user: createdUser, created: true };
  }

  if (user.organizationId !== organizationId) {
    throw new Error('The admin email already belongs to another organization.');
  }
  if (user.status !== 'active') {
    throw new Error(
      'The admin user exists but is not active; activate it manually.',
    );
  }
  return { user, created: false };
}

async function assignRole(tx, userId, roleId, organizationId) {
  await tx.userRole.upsert({
    where: { userId_roleId: { userId, roleId } },
    update: { organizationId },
    create: { userId, roleId, organizationId },
  });
}

/** All writes happen in one transaction so a failure leaves nothing half-created. */
async function bootstrap(prisma, config, passwordHash) {
  return prisma.$transaction(async (tx) => {
    const organization = await ensureOrganization(tx, config);
    const branch = await ensureBranch(tx, organization.id, config);
    const superAdminRoleId = await ensureRoles(tx, organization.id);
    await grantAllPermissions(tx, superAdminRoleId);
    const { user, created } = await ensureAdminUser(
      tx,
      organization.id,
      config,
      passwordHash,
    );
    await assignRole(tx, user.id, superAdminRoleId, organization.id);
    return { organization, branch, user, created };
  });
}

/** Prints identifiers only: never the password or the database URL. */
function printSummary(result) {
  process.stdout.write('Production bootstrap complete.\n');
  process.stdout.write(
    `Organization: ${result.organization.name} (${result.organization.id})\n`,
  );
  process.stdout.write(
    `First branch: ${result.branch.name} (${result.branch.id})\n`,
  );
  process.stdout.write(
    `Super admin: ${result.user.email} (${
      result.created ? 'created' : 'existing; password unchanged'
    })\n`,
  );
  process.stdout.write(
    'The admin password was not printed. Remove BOOTSTRAP_* variables after use.\n',
  );
}

async function main() {
  const config = readConfig();
  const passwordHash = await hash(config.adminPassword, 12);
  const prisma = new PrismaClient();

  try {
    printSummary(await bootstrap(prisma, config, passwordHash));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(
    `Bootstrap failed: ${
      error instanceof Error ? error.message : String(error)
    }`,
  );
  process.exitCode = 1;
});
