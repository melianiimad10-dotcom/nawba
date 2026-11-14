import { ForbiddenException, Injectable } from '@nestjs/common';
import type {
  MyProfileDto,
  UpdateMyProfileInput,
} from '@workforce/shared';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class SelfServiceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async getProfile(user: AuthUser): Promise<MyProfileDto> {
    const dbUser = await this.prisma.user.findUnique({
      where: { id: user.userId },
      include: {
        employee: {
          include: {
            branch: { select: { id: true, name: true } },
            department: { select: { id: true, name: true } },
          },
        },
      },
    });

    if (!dbUser || dbUser.status !== 'active') {
      throw new ForbiddenException('Invalid session');
    }

    return {
      user: {
        id: dbUser.id,
        email: dbUser.email,
        fullName: dbUser.fullName,
        organizationId: dbUser.organizationId,
        branchId: dbUser.branchId ?? undefined,
        employeeId: dbUser.employeeId ?? undefined,
        roles: user.roles,
      },
      employee: dbUser.employee
        ? {
            id: dbUser.employee.id,
            employeeNumber: dbUser.employee.employeeNumber,
            fullName: dbUser.employee.fullName,
            email: dbUser.employee.email,
            phone: dbUser.employee.phone,
            address: dbUser.employee.address,
            emergencyContactName:
              dbUser.employee.emergencyContactName,
            emergencyContactPhone:
              dbUser.employee.emergencyContactPhone,
            jobTitle: dbUser.employee.jobTitle,
            employmentType: dbUser.employee.employmentType,
            status: dbUser.employee.status,
            startDate: dbUser.employee.startDate
              .toISOString()
              .slice(0, 10),
            branch: dbUser.employee.branch,
            department: dbUser.employee.department,
          }
        : null,
    };
  }

  async updateProfile(
    input: UpdateMyProfileInput,
    user: AuthUser,
  ): Promise<MyProfileDto> {
    if (!user.employeeId) {
      throw new ForbiddenException(
        'Employee account is not linked',
      );
    }

    const employee = await this.prisma.employee.findUnique({
      where: { id: user.employeeId },
    });

    if (!employee || employee.organizationId !== user.organizationId) {
      throw new ForbiddenException('Employee access denied');
    }

    const updated = await this.prisma.employee.update({
      where: { id: employee.id },
      data: {
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.address !== undefined
          ? { address: input.address }
          : {}),
        ...(input.emergencyContactName !== undefined
          ? { emergencyContactName: input.emergencyContactName }
          : {}),
        ...(input.emergencyContactPhone !== undefined
          ? { emergencyContactPhone: input.emergencyContactPhone }
          : {}),
      },
    });

    await this.audit.record({
      organizationId: employee.organizationId,
      branchId: employee.branchId,
      actorUserId: user.userId,
      actorRole: user.roles.join(','),
      action: 'employee.profile.updated',
      entityType: 'employee',
      entityId: employee.id,
      before: {
        phone: employee.phone,
        address: employee.address,
        emergencyContactName: employee.emergencyContactName,
        emergencyContactPhone: employee.emergencyContactPhone,
      },
      after: {
        phone: updated.phone,
        address: updated.address,
        emergencyContactName: updated.emergencyContactName,
        emergencyContactPhone: updated.emergencyContactPhone,
      },
    });

    return this.getProfile(user);
  }
}
