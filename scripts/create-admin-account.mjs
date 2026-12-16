/**
 * Create or reset ONE administrator account in the database that
 * DATABASE_URL points to. Unlike the demo seed, this creates no demo
 * organization content, employees, or attendance data, so it is safe to
 * run against a deployed environment.
 *
 * Existing accounts are left untouched unless RESET_PASSWORD=YES is set.
 * The password and DATABASE_URL are never printed.
 *
 * Required environment:
 *   CONFIRM=YES
 *   DATABASE_URL
 *   ADMIN_EMAIL
 *   ADMIN_PASSWORD            (12-128 characters)
 *
 * Optional:
 *   ADMIN_FULL_NAME           (default: Super Administrator)
 *   ADMIN_ORGANIZATION_NAME   (required only when several organizations exist)
 *   RESET_PASSWORD=YES        (also replace the password of an existing account)
 *   DRY_RUN=YES               (read-only: print the plan, change nothing)
 *
 * Usage:
 *   node --env-file=.env scripts/create-admin-account.mjs
 */

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const { hash } = require('bcryptjs');

import PERMISSIONS from './permissions.json' with { type: 'json' };

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

function optional(name, fallback) {
  return process.env[name]?.trim() || fallback;
}

function flag(name) {
  return process.env[name]?.trim().toUpperCase() === 'YES';
}

/** Reads and validates the environment before opening a database connection. */
function readConfig() {
  if (!flag('CONFIRM')) {
    throw new Error('Set CONFIRM=YES to acknowledge this writes to the database.');
  }

  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error('DATABASE_URL is required.');
  }

  const config = {
    email: required('ADMIN_EMAIL').toLowerCase(),
    password: required('ADMIN_PASSWORD'),
    fullName: optional('ADMIN_FULL_NAME', 'Super Administrator'),
    // Only overwrite the name of an existing account when it was set explicitly.
    fullNameProvided: Boolean(process.env.ADMIN_FULL_NAME),
    organizationName: process.env.ADMIN_ORGANIZATION_NAME?.trim(),
    resetPassword: flag('RESET_PASSWORD'),
    dryRun: flag('DRY_RUN'),
  };

  if (config.password.length < 12 || config.password.length > 128) {
    throw new Error('ADMIN_PASSWORD must be 12-128 characters.');
  }
  return config;
}

function quotedNames(organizations) {
  return organizations.map((row) => `"${row.name}"`).join(', ');
}

/**
 * Picks the target organization: the one named by ADMIN_ORGANIZATION_NAME,
 * or the only one that exists. Never guesses when several exist.
 */
async function resolveOrganization(prisma, organizationName) {
  const organizations = await prisma.organization.findMany({
    select: { id: true, name: true },
    orderBy: { createdAt: 'asc' },
  });

  if (organizations.length === 0) {
    throw new Error(
      'No organization exists. Run scripts/bootstrap-production.mjs first.',
    );
  }

  if (organizationName) {
    const match = organizations.find((row) => row.name === organizationName);
    if (!match) {
      throw new Error(
        `No organization named "${organizationName}". Existing: ${quotedNames(organizations)}.`,
      );
    }
    return match;
  }

  if (organizations.length === 1) return organizations[0];

  throw new Error(
    `${organizations.length} organizations exist. Set ADMIN_ORGANIZATION_NAME to one of: ${quotedNames(organizations)}.`,
  );
}

function describePlan(existing, resetPassword) {
  if (!existing) return 'create';
  return resetPassword ? 'reset password and unlock' : 'leave unchanged';
}

function printPlan(organization, config, existing) {
  process.stdout.write(`organization : ${organization.name}\n`);
  process.stdout.write(`email        : ${config.email}\n`);
  process.stdout.write(
    `account      : ${existing ? `exists (${existing.status})` : 'missing'}\n`,
  );
  process.stdout.write(
    `action       : ${describePlan(existing, config.resetPassword)}\n`,
  );
}

/** Upserts the organization's super_admin role and grants it every permission. */
async function ensureSuperAdminRole(prisma, organizationId) {
  const role = await prisma.role.upsert({
    where: { organizationId_name: { organizationId, name: 'super_admin' } },
    update: {},
    create: {
      organizationId,
      name: 'super_admin',
      description: 'super_admin role',
    },
  });

  for (const [code, description] of PERMISSIONS) {
    const permission = await prisma.permission.upsert({
      where: { code },
      update: {},
      create: { code, description },
    });

    const link = { roleId: role.id, permissionId: permission.id };
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: link },
      update: {},
      create: link,
    });
  }
  return role;
}

/**
 * Creates the account, or resets an existing one: new password, unlocked,
 * active, and tokenVersion bumped so every open session is signed out.
 */
async function upsertAdminUser(prisma, organizationId, config, existing) {
  const passwordHash = await hash(config.password, 12);

  return prisma.user.upsert({
    where: { email: config.email },
    update: {
      organizationId,
      passwordHash,
      status: 'active',
      failedLoginAttempts: 0,
      lockedUntil: null,
      ...(existing ? { tokenVersion: { increment: 1 } } : {}),
      ...(config.fullNameProvided ? { fullName: config.fullName } : {}),
    },
    create: {
      organizationId,
      email: config.email,
      passwordHash,
      fullName: config.fullName,
    },
  });
}

async function assignRole(prisma, userId, roleId, organizationId) {
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId, roleId } },
    update: { organizationId },
    create: { userId, roleId, organizationId },
  });
}

async function run(prisma, config) {
  const organization = await resolveOrganization(prisma, config.organizationName);
  const existing = await prisma.user.findUnique({
    where: { email: config.email },
    select: { id: true, organizationId: true, status: true, lockedUntil: true },
  });

  printPlan(organization, config, existing);

  if (existing && !config.resetPassword) {
    process.stdout.write(
      'No change. Set RESET_PASSWORD=YES to replace the password.\n',
    );
    return;
  }

  if (config.dryRun) {
    process.stdout.write('DRY_RUN=YES — no rows were written.\n');
    return;
  }

  const role = await ensureSuperAdminRole(prisma, organization.id);
  const user = await upsertAdminUser(prisma, organization.id, config, existing);
  await assignRole(prisma, user.id, role.id, organization.id);

  process.stdout.write(
    `done         : ${existing ? 'updated' : 'created'} super_admin\n`,
  );
  process.stdout.write('Password was hashed with bcrypt and was not printed.\n');
}

async function main() {
  const config = readConfig();
  const prisma = new PrismaClient();
  try {
    await run(prisma, config);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(`failed: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
});
