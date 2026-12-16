import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  AssignShiftInput,
  ListShiftAssignmentsQuery,
  ShiftAssignmentDto,
} from '@nawba/shared';
import { AuditService, auditActor } from '../audit/audit.service';
import type { AuthUser } from '../common/auth/auth-user';
import {
  assertBranchAccess,
  canAccessAllBranches,
} from '../common/auth/access';
import { PrismaService } from '../prisma/prisma.service';
import { requireShiftBranch, requireShiftEmployee } from './shifts.access';
import {
  ASSIGNMENT_INCLUDE,
  SHIFT_INCLUDE,
  toAssignmentDto,
  toDate,
  type AssignmentRecord,
} from './shifts.records';

@Injectable()
export class ShiftAssignmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Assigns an active employee to a branch shift over an effective date range. */
  async assign(
    input: AssignShiftInput,
    user: AuthUser,
  ): Promise<ShiftAssignmentDto> {
    const { employee, shift, effectiveFrom, effectiveTo } =
      await this.validateAssignment(input, user);

    let assignment: AssignmentRecord;
    try {
      assignment = await this.prisma.shiftAssignment.create({
        data: {
          organizationId: shift.organizationId,
          branchId: shift.branchId,
          employeeId: employee.id,
          shiftId: shift.id,
          effectiveFrom,
          effectiveTo,
        },
        include: ASSIGNMENT_INCLUDE,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new BadRequestException(
          'This shift is already assigned to the employee from that date',
        );
      }
      throw error;
    }

    await this.audit.record({
      organizationId: shift.organizationId,
      branchId: shift.branchId,
      ...auditActor(user),
      action: 'shift.assigned',
      entityType: 'shift_assignment',
      entityId: assignment.id,
      after: {
        employeeId: employee.id,
        shiftId: shift.id,
        effectiveFrom: input.effectiveFrom,
        effectiveTo: input.effectiveTo ?? null,
      },
    });
    return toAssignmentDto(assignment);
  }

  private async validateAssignment(input: AssignShiftInput, user: AuthUser) {
    const employee = await requireShiftEmployee(
      this.prisma,
      input.employeeId,
      user,
    );
    if (employee.status !== 'active') {
      throw new BadRequestException('Employee is not active');
    }

    const shift = await this.prisma.shift.findUnique({
      where: { id: input.shiftId },
      include: SHIFT_INCLUDE,
    });
    if (!shift) throw new NotFoundException('Shift not found');
    assertBranchAccess(user, shift.organizationId, shift.branchId);
    if (
      shift.organizationId !== employee.organizationId ||
      shift.branchId !== employee.branchId
    ) {
      throw new BadRequestException('Shift and employee must share a branch');
    }

    const effectiveFrom = toDate(input.effectiveFrom);
    const effectiveTo = input.effectiveTo ? toDate(input.effectiveTo) : null;
    if (
      effectiveFrom.getTime() < shift.effectiveFrom.getTime() ||
      (shift.effectiveTo && effectiveFrom.getTime() > shift.effectiveTo.getTime())
    ) {
      throw new BadRequestException(
        'Assignment start is outside the shift effective range',
      );
    }
    if (effectiveTo && effectiveTo.getTime() < effectiveFrom.getTime()) {
      throw new BadRequestException(
        'Effective end must be on or after the start',
      );
    }
    return { employee, shift, effectiveFrom, effectiveTo };
  }

  async listAssignments(
    query: ListShiftAssignmentsQuery,
    user: AuthUser,
  ): Promise<ShiftAssignmentDto[]> {
    const where: Prisma.ShiftAssignmentWhereInput = {
      organizationId: user.organizationId,
    };

    if (!canAccessAllBranches(user)) {
      if (!user.branchId) {
        throw new ForbiddenException('Branch scope required');
      }
      where.branchId = user.branchId;
    } else if (query.branchId) {
      const branch = await requireShiftBranch(
        this.prisma,
        query.branchId,
        user.organizationId,
        user,
      );
      where.branchId = branch.id;
    }

    if (query.employeeId) {
      const employee = await requireShiftEmployee(
        this.prisma,
        query.employeeId,
        user,
      );
      where.employeeId = employee.id;
    }

    if (query.shiftId) {
      const shift = await this.prisma.shift.findUnique({
        where: { id: query.shiftId },
        select: { id: true, organizationId: true },
      });

      if (
        !shift ||
        shift.organizationId !== user.organizationId
      ) {
        throw new NotFoundException('Shift not found');
      }

      where.shiftId = shift.id;
    }

    const assignments = await this.prisma.shiftAssignment.findMany(
      {
        where,
        include: ASSIGNMENT_INCLUDE,
        orderBy: { effectiveFrom: 'desc' },
      },
    );

    return assignments.map((assignment) =>
      toAssignmentDto(assignment),
    );
  }

  async endAssignment(
    id: string,
    user: AuthUser,
  ): Promise<ShiftAssignmentDto> {
    const assignment = await this.prisma.shiftAssignment.findUnique({
      where: { id },
      include: ASSIGNMENT_INCLUDE,
    });

    if (!assignment) {
      throw new NotFoundException('Shift assignment not found');
    }

    assertBranchAccess(
      user,
      assignment.organizationId,
      assignment.branchId,
    );

    if (assignment.effectiveTo) {
      throw new BadRequestException('Assignment already ended');
    }

    const effectiveTo = new Date(
      `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`,
    );

    if (effectiveTo.getTime() < assignment.effectiveFrom.getTime()) {
      throw new BadRequestException('Assignment has not started');
    }

    const updated = await this.prisma.shiftAssignment.update({
      where: { id },
      data: { effectiveTo },
      include: ASSIGNMENT_INCLUDE,
    });

    await this.audit.record({
      organizationId: assignment.organizationId,
      branchId: assignment.branchId,
      ...auditActor(user),
      action: 'shift.assignment.ended',
      entityType: 'shift_assignment',
      entityId: assignment.id,
      after: { effectiveTo: effectiveTo.toISOString().slice(0, 10) },
    });

    return toAssignmentDto(updated);
  }
}
