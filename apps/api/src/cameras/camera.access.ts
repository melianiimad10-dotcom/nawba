import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { Camera } from '@prisma/client';
import { ADMIN_ROLES, type AuthUser } from '../common/auth';
import type { PrismaService } from '../prisma/prisma.service';

/** Roles that may see a picture. Human resources and accounting may not. */
export const CAMERA_VIEWER_ROLES = [...ADMIN_ROLES, 'branch_manager'] as const;

/**
 * Rows a viewer may reach. Unlike other modules, a super administrator stays
 * inside one organization: a company's pictures belong to that company.
 */
export function cameraScope(user: AuthUser): {
  organizationId: string;
  branchId?: string;
} {
  const { organizationId, branchId, roles } = user;
  if (ADMIN_ROLES.some((role) => roles.includes(role))) {
    return { organizationId };
  }
  if (roles.includes('branch_manager') && branchId) {
    return { organizationId, branchId };
  }
  throw new ForbiddenException('Camera access denied');
}

/** Finds a camera in the caller's scope; any other one does not exist. */
export async function requireCamera(
  prisma: Pick<PrismaService, 'camera'>,
  id: string,
  user: AuthUser,
): Promise<Camera> {
  const camera = await prisma.camera.findFirst({
    where: { id, archivedAt: null, ...cameraScope(user) },
  });
  if (!camera) throw new NotFoundException('Camera not found');
  return camera;
}
