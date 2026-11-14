import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  AssignShiftInput,
  CreateShiftInput,
  ListShiftAssignmentsQuery,
  ListShiftsQuery,
  ShiftAssignmentDto,
  ShiftDto,
  UpdateShiftInput,
} from '@workforce/shared';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/auth/auth-user';
import {
  assertBranchAccess,
  assertEmployeeReadAccess,
  assertOrganizationAccess,
  canAccessAllBranches,
} from '../common/auth/access';
import { PrismaService } from '../prisma/prisma.service';

const SHIFT_INCLUDE = {
  branch: { select: { name: true } },
  _count: { select: { assignments: true } },
} satisfies Prisma.ShiftInclude;

type ShiftRecord = Prisma.ShiftGetPayload<{
  include: typeof SHIFT_INCLUDE;
}>;

const ASSIGNMENT_INCLUDE = {
  employee: { select: { fullName: true, employeeNumber: true } },
  branch: { select: { name: true } },
  shift: { select: { name: true } },
} satisfies Prisma.ShiftAssignmentInclude;

type AssignmentRecord = Prisma.ShiftAssignmentGetPayload<{
  include: typeof ASSIGNMENT_INCLUDE;
}>;

@Injectable()
export class ShiftsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(
    query: ListShiftsQuery,
    user: AuthUser,
  ): Promise<ShiftDto[]> {
    const where: Prisma.ShiftWhereInput = {
      organizationId: user.organizationId,
    };

    if (!canAccessAllBranches(user)) {
      if (!user.branchId) {
        throw new ForbiddenException('Branch scope required');
      }
      where.branchId = user.branchId;
    } else if (query.branchId) {
      const branch = await this.requireBranch(
        query.branchId,
        user.organizationId,
        user,
      );
      where.branchId = branch.id;
    }

    if (query.employeeId) {
      const employee = await this.requireEmployee(
        query.employeeId,
        user,
      );
      where.branchId = employee.branchId;
      where.assignments = { some: { employeeId: employee.id } };
    }

    if (query.activeOn) {
      const date = this.toDate(query.activeOn);
      where.effectiveFrom = { lte: date };
      where.OR = [
        { effectiveTo: null },
        { effectiveTo: { gte: date } },
      ];
    }

    const shifts = await this.prisma.shift.findMany({
      where,
      include: SHIFT_INCLUDE,
      orderBy: [{ name: 'asc' }],
    });

    return shifts.map((shift) => this.toDto(shift));
  }

  async create(
    input: CreateShiftInput,
    user: AuthUser,
  ): Promise<ShiftDto> {
    const organizationId =
      input.organizationId ?? user.organizationId;
    assertOrganizationAccess(user, organizationId);

    const branch = await this.requireBranch(
      input.branchId,
      organizationId,
      user,
    );

    const shift = await this.prisma.shift.create({
      data: {
        organizationId,
        branchId: branch.id,
        name: input.name,
        startMinute: input.startMinute,
        endMinute: input.endMinute,
        breakMinutes: input.breakMinutes,
        graceMinutes: input.graceMinutes,
        workingDays: input.workingDays,
        overtimeEligible: input.overtimeEligible,
        effectiveFrom: this.toDate(input.effectiveFrom),
        effectiveTo: input.effectiveTo
          ? this.toDate(input.effectiveTo)
          : null,
      },
      include: SHIFT_INCLUDE,
    });

    await this.audit.record({
      organizationId,
      branchId: branch.id,
      actorUserId: user.userId,
      actorRole: user.roles.join(','),
      action: 'shift.created',
      entityType: 'shift',
      entityId: shift.id,
      after: {
        name: shift.name,
        startMinute: shift.startMinute,
        endMinute: shift.endMinute,
        workingDays: shift.workingDays,
      },
    });

    return this.toDto(shift);
  }

  async update(
    id: string,
    input: UpdateShiftInput,
    user: AuthUser,
  ): Promise<ShiftDto> {
    const shift = await this.prisma.shift.findUnique({
      where: { id },
      include: SHIFT_INCLUDE,
    });

    if (!shift) {
      throw new NotFoundException('Shift not found');
    }

    assertBranchAccess(user, shift.organizationId, shift.branchId);

    const startMinute = input.startMinute ?? shift.startMinute;
    const endMinute = input.endMinute ?? shift.endMinute;

    if (startMinute === endMinute) {
      throw new BadRequestException(
        'Start and end times must differ',
      );
    }

    const effectiveFrom = input.effectiveFrom
      ? this.toDate(input.effectiveFrom)
      : shift.effectiveFrom;
    const effectiveTo =
      input.effectiveTo === null
        ? null
        : input.effectiveTo
          ? this.toDate(input.effectiveTo)
          : shift.effectiveTo;

    if (
      effectiveTo &&
      effectiveTo.getTime() < effectiveFrom.getTime()
    ) {
      throw new BadRequestException(
        'Effective end must be on or after the start',
      );
    }

    const updated = await this.prisma.shift.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.startMinute !== undefined
          ? { startMinute: input.startMinute }
          : {}),
        ...(input.endMinute !== undefined
          ? { endMinute: input.endMinute }
          : {}),
        ...(input.breakMinutes !== undefined
          ? { breakMinutes: input.breakMinutes }
          : {}),
        ...(input.graceMinutes !== undefined
          ? { graceMinutes: input.graceMinutes }
          : {}),
        ...(input.workingDays !== undefined
          ? { workingDays: input.workingDays }
          : {}),
        ...(input.overtimeEligible !== undefined
          ? { overtimeEligible: input.overtimeEligible }
          : {}),
        ...(input.effectiveFrom !== undefined
          ? { effectiveFrom }
          : {}),
        ...(input.effectiveTo !== undefined
          ? { effectiveTo }
          : {}),
      },
      include: SHIFT_INCLUDE,
    });

    await this.audit.record({
      organizationId: shift.organizationId,
      branchId: shift.branchId,
      actorUserId: user.userId,
      actorRole: user.roles.join(','),
      action: 'shift.updated',
      entityType: 'shift',
      entityId: shift.id,
      before: {
        name: shift.name,
        startMinute: shift.startMinute,
        endMinute: shift.endMinute,
        workingDays: shift.workingDays,
      },
      after: {
        name: updated.name,
        startMinute: updated.startMinute,
        endMinute: updated.endMinute,
        workingDays: updated.workingDays,
      },
    });

    return this.toDto(updated);
  }

  async assign(
    input: AssignShiftInput,
    user: AuthUser,
  ): Promise<ShiftAssignmentDto> {
    const employee = await this.requireEmployee(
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

    if (!shift) {
      throw new NotFoundException('Shift not found');
    }

    assertBranchAccess(user, shift.organizationId, shift.branchId);

    if (
      shift.organizationId !== employee.organizationId ||
      shift.branchId !== employee.branchId
    ) {
      throw new BadRequestException(
        'Shift and employee must share a branch',
      );
    }

    const effectiveFrom = this.toDate(input.effectiveFrom);
    const effectiveTo = input.effectiveTo
      ? this.toDate(input.effectiveTo)
      : null;

    if (
      effectiveFrom.getTime() < shift.effectiveFrom.getTime() ||
      (shift.effectiveTo &&
        effectiveFrom.getTime() > shift.effectiveTo.getTime())
    ) {
      throw new BadRequestException(
        'Assignment start is outside the shift effective range',
      );
    }

    if (
      effectiveTo &&
      effectiveTo.getTime() < effectiveFrom.getTime()
    ) {
      throw new BadRequestException(
        'Effective end must be on or after the start',
      );
    }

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
      actorUserId: user.userId,
      actorRole: user.roles.join(','),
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

    return this.toAssignmentDto(assignment);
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
      const branch = await this.requireBranch(
        query.branchId,
        user.organizationId,
        user,
      );
      where.branchId = branch.id;
    }

    if (query.employeeId) {
      const employee = await this.requireEmployee(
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
      this.toAssignmentDto(assignment),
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
      actorUserId: user.userId,
      actorRole: user.roles.join(','),
      action: 'shift.assignment.ended',
      entityType: 'shift_assignment',
      entityId: assignment.id,
      after: { effectiveTo: effectiveTo.toISOString().slice(0, 10) },
    });

    return this.toAssignmentDto(updated);
  }

  private async requireBranch(
    branchId: string,
    organizationId: string,
    user: AuthUser,
  ) {
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      select: { id: true, organizationId: true },
    });

    if (!branch || branch.organizationId !== organizationId) {
      throw new NotFoundException('Branch not found');
    }

    assertBranchAccess(user, organizationId, branch.id);
    return branch;
  }

  private async requireEmployee(employeeId: string, user: AuthUser) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: {
        id: true,
        fullName: true,
        employeeNumber: true,
        organizationId: true,
        branchId: true,
        status: true,
      },
    });

    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    assertEmployeeReadAccess(user, employee);
    return employee;
  }

  private toDate(value: string): Date {
    return new Date(`${value}T00:00:00.000Z`);
  }

  private toIsoDate(value: Date | null): string | null {
    return value ? value.toISOString().slice(0, 10) : null;
  }

  private toDto(shift: ShiftRecord): ShiftDto {
    return {
      id: shift.id,
      organizationId: shift.organizationId,
      branchId: shift.branchId,
      branchName: shift.branch.name,
      name: shift.name,
      startMinute: shift.startMinute,
      endMinute: shift.endMinute,
      breakMinutes: shift.breakMinutes,
      graceMinutes: shift.graceMinutes,
      workingDays: shift.workingDays,
      overtimeEligible: shift.overtimeEligible,
      effectiveFrom: this.toIsoDate(shift.effectiveFrom) ?? '',
      effectiveTo: this.toIsoDate(shift.effectiveTo),
      assignmentCount: shift._count.assignments,
      createdAt: shift.createdAt.toISOString(),
      updatedAt: shift.updatedAt.toISOString(),
    };
  }

  private toAssignmentDto(
    assignment: AssignmentRecord,
  ): ShiftAssignmentDto {
    return {
      id: assignment.id,
      employeeId: assignment.employeeId,
      employeeName: assignment.employee.fullName,
      employeeNumber: assignment.employee.employeeNumber,
      branchId: assignment.branchId,
      branchName: assignment.branch.name,
      shiftId: assignment.shiftId,
      shiftName: assignment.shift.name,
      effectiveFrom:
        this.toIsoDate(assignment.effectiveFrom) ?? '',
      effectiveTo: this.toIsoDate(assignment.effectiveTo),
      createdAt: assignment.createdAt.toISOString(),
    };
  }
}
