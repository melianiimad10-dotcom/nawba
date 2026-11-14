/**
 * One-off production bootstrap for Workforce OS.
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

const ROLE_NAMES = [
  'super_admin',
  'company_admin',
  'branch_manager',
  'hr_manager',
  'accountant',
  'employee',
];

const PERMISSIONS = [
  ['organizations:manage', 'Manage organizations'],
  ['branches:manage', 'Manage branches'],
  ['departments:manage', 'Manage departments'],
  ['employees:manage', 'Manage employees'],
  ['employees:read', 'Read employees'],
  ['attendance:manage', 'Manage attendance'],
  ['attendance:read', 'Read attendance'],
  ['audit:read', 'Read audit logs'],
];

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

async function main() {
  if (process.env.BOOTSTRAP_CONFIRM !== 'YES') {
    throw new Error(
      'Refusing to run. Set BOOTSTRAP_CONFIRM=YES after owner approval.',
    );
  }

  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required.');
  }

  const organizationName = required('BOOTSTRAP_ORGANIZATION_NAME');
  const timezone = optional(
    'BOOTSTRAP_ORGANIZATION_TIMEZONE',
    'Africa/Algiers',
  );
  const language = optional('BOOTSTRAP_ORGANIZATION_LANGUAGE', 'ar');
  const branchName = required('BOOTSTRAP_BRANCH_NAME');
  const branchAddress =
    process.env.BOOTSTRAP_BRANCH_ADDRESS?.trim() || null;
  const adminEmail = required('BOOTSTRAP_ADMIN_EMAIL').toLowerCase();
  const adminPassword = requiredRaw('BOOTSTRAP_ADMIN_PASSWORD');
  const adminFullName = required('BOOTSTRAP_ADMIN_FULL_NAME');

  checkLength(organizationName, 'BOOTSTRAP_ORGANIZATION_NAME', 2, 120);
  checkLength(branchName, 'BOOTSTRAP_BRANCH_NAME', 2, 120);
  checkLength(adminFullName, 'BOOTSTRAP_ADMIN_FULL_NAME', 2, 160);

  if (branchAddress && branchAddress.length > 255) {
    throw new Error('BOOTSTRAP_BRANCH_ADDRESS must be at most 255 characters.');
  }

  if (adminPassword.length < 12 || adminPassword.length > 128) {
    throw new Error('BOOTSTRAP_ADMIN_PASSWORD must be 12-128 characters.');
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
    throw new Error('BOOTSTRAP_ADMIN_EMAIL is not a valid email address.');
  }

  if (!['ar', 'fr', 'en'].includes(language)) {
    throw new Error(
      'BOOTSTRAP_ORGANIZATION_LANGUAGE must be one of: ar, fr, en.',
    );
  }

  try {
    new Intl.DateTimeFormat('en', { timeZone: timezone });
  } catch {
    throw new Error(
      'BOOTSTRAP_ORGANIZATION_TIMEZONE is not a valid IANA timezone.',
    );
  }

  const passwordHash = await hash(adminPassword, 12);
  const prisma = new PrismaClient();

  try {
    const result = await prisma.$transaction(async (tx) => {
      const organizations = await tx.organization.findMany({
        where: { name: organizationName },
        orderBy: { createdAt: 'asc' },
        take: 2,
      });

      if (organizations.length > 1) {
        throw new Error(
          'Multiple organizations share this name; resolve the duplicate manually.',
        );
      }

      let organization = organizations[0];

      if (!organization) {
        organization = await tx.organization.create({
          data: {
            name: organizationName,
            timezone,
            language,
          },
        });
      }

      let branch = await tx.branch.findFirst({
        where: {
          organizationId: organization.id,
          name: branchName,
        },
      });

      if (!branch) {
        branch = await tx.branch.create({
          data: {
            organizationId: organization.id,
            name: branchName,
            address: branchAddress,
          },
        });
      }

      const roles = new Map();

      for (const name of ROLE_NAMES) {
        const role = await tx.role.upsert({
          where: {
            organizationId_name: {
              organizationId: organization.id,
              name,
            },
          },
          update: {},
          create: {
            organizationId: organization.id,
            name,
            description: `${name} role`,
          },
        });
        roles.set(name, role.id);
      }

      const superAdminRoleId = roles.get('super_admin');

      if (!superAdminRoleId) {
        throw new Error('super_admin role was not created.');
      }

      for (const [code, description] of PERMISSIONS) {
        const permission = await tx.permission.upsert({
          where: { code },
          update: {},
          create: { code, description },
        });

        await tx.rolePermission.upsert({
          where: {
            roleId_permissionId: {
              roleId: superAdminRoleId,
              permissionId: permission.id,
            },
          },
          update: {},
          create: {
            roleId: superAdminRoleId,
            permissionId: permission.id,
          },
        });
      }

      let user = await tx.user.findUnique({
        where: { email: adminEmail },
      });
      let created = false;

      if (user) {
        if (user.organizationId !== organization.id) {
          throw new Error(
            'The admin email already belongs to another organization.',
          );
        }

        if (user.status !== 'active') {
          throw new Error(
            'The admin user exists but is not active; activate it manually.',
          );
        }
      } else {
        user = await tx.user.create({
          data: {
            organizationId: organization.id,
            email: adminEmail,
            passwordHash,
            fullName: adminFullName,
            status: 'active',
            passwordChangedAt: new Date(),
          },
        });
        created = true;
      }

      await tx.userRole.upsert({
        where: {
          userId_roleId: {
            userId: user.id,
            roleId: superAdminRoleId,
          },
        },
        update: {
          organizationId: organization.id,
        },
        create: {
          userId: user.id,
          roleId: superAdminRoleId,
          organizationId: organization.id,
        },
      });

      return { organization, branch, user, created };
    });

    console.log('Production bootstrap complete.');
    console.log(
      `Organization: ${result.organization.name} (${result.organization.id})`,
    );
    console.log(
      `First branch: ${result.branch.name} (${result.branch.id})`,
    );
    console.log(
      `Super admin: ${result.user.email} (${
        result.created ? 'created' : 'existing; password unchanged'
      })`,
    );
    console.log(
      'The admin password was not printed. Remove BOOTSTRAP_* variables after use.',
    );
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
