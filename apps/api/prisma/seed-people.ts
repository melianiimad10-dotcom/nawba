import { PrismaClient } from '@prisma/client';
import {
  DEMO_EMPLOYEES,
  DEMO_SHIFT_START,
  PERMISSIONS,
  ROLE_NAMES,
} from './seed-data';

/** Upserts demo employees and links each to their scheduled branch shift. */
export async function seedEmployeesAndAssignments(
  prisma: PrismaClient,
  organizationId: string,
) {
  const savedList = await Promise.all(
    DEMO_EMPLOYEES.map(async (employee) => {
      const saved = await prisma.employee.upsert({
        where: {
          organizationId_employeeNumber: {
            organizationId,
            employeeNumber: employee.number,
          },
        },
        update: {
          fullName: employee.name,
          branchId: employee.branchId,
          departmentId: employee.departmentId,
          jobTitle: employee.jobTitle,
          startDate: new Date(employee.startDate),
          status: 'active',
        },
        create: {
          id: employee.id,
          organizationId,
          branchId: employee.branchId,
          departmentId: employee.departmentId,
          employeeNumber: employee.number,
          fullName: employee.name,
          jobTitle: employee.jobTitle,
          employmentType: 'full_time',
          status: 'active',
          startDate: new Date(employee.startDate),
        },
      });
      await prisma.shiftAssignment.upsert({
        where: {
          employeeId_shiftId_effectiveFrom: {
            employeeId: saved.id,
            shiftId: employee.shiftId,
            effectiveFrom: DEMO_SHIFT_START,
          },
        },
        update: {
          organizationId,
          branchId: employee.branchId,
          effectiveTo: null,
        },
        create: {
          organizationId,
          branchId: employee.branchId,
          employeeId: saved.id,
          shiftId: employee.shiftId,
          effectiveFrom: DEMO_SHIFT_START,
        },
      });
      return [employee.id, { id: saved.id, branchId: saved.branchId }] as const;
    }),
  );
  return new Map(savedList);
}

/** Upserts RBAC roles and binds core permissions to `super_admin`. */
export async function seedRolesAndPermissions(
  prisma: PrismaClient,
  organizationId: string,
) {
  const roleEntries = await Promise.all(
    ROLE_NAMES.map(async (name) => {
      const role = await prisma.role.upsert({
        where: { organizationId_name: { organizationId, name } },
        update: {},
        create: { organizationId, name, description: `${name} role` },
      });
      return [name, role.id] as const;
    }),
  );
  const roles = new Map<string, string>(roleEntries);
  const superAdminRoleId = roles.get('super_admin');
  if (!superAdminRoleId) {
    throw new Error('super_admin role was not created');
  }

  await Promise.all(
    PERMISSIONS.map(async ([code, description]) => {
      const permission = await prisma.permission.upsert({
        where: { code },
        update: {},
        create: { code, description },
      });
      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: superAdminRoleId,
            permissionId: permission.id,
          },
        },
        update: {},
        create: { roleId: superAdminRoleId, permissionId: permission.id },
      });
    }),
  );
  return { roles, superAdminRoleId };
}
