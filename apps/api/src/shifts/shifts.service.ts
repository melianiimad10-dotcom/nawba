import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type {
  CreateShiftInput,
  ListShiftsQuery,
  ShiftDto,
  UpdateShiftInput,
} from '@nawba/shared';
import { AuditService, auditActor } from '../audit/audit.service';
import type { AuthUser } from '../common/auth/auth-user';
import {
  assertBranchAccess,
  assertOrganizationAccess,
  canAccessAllBranches,
} from '../common/auth/access';
import { PrismaService } from '../prisma/prisma.service';
import { requireShiftBranch, requireShiftEmployee } from './shifts.access';
import { SHIFT_INCLUDE, toDate, toShiftDto } from './shifts.records';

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
      where.branchId = employee.branchId;
      where.assignments = { some: { employeeId: employee.id } };
    }

    if (query.activeOn) {
      const date = toDate(query.activeOn);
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

    return shifts.map((shift) => toShiftDto(shift));
  }

  async create(
    input: CreateShiftInput,
    user: AuthUser,
  ): Promise<ShiftDto> {
    const organizationId =
      input.organizationId ?? user.organizationId;
    assertOrganizationAccess(user, organizationId);

    const branch = await requireShiftBranch(
      this.prisma,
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
        effectiveFrom: toDate(input.effectiveFrom),
        effectiveTo: input.effectiveTo
          ? toDate(input.effectiveTo)
          : null,
      },
      include: SHIFT_INCLUDE,
    });

    await this.audit.record({
      organizationId,
      branchId: branch.id,
      ...auditActor(user),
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

    return toShiftDto(shift);
  }

  /** Updates an existing shift schedule and records an audit trail entry. */
  async update(
    id: string,
    input: UpdateShiftInput,
    user: AuthUser,
  ): Promise<ShiftDto> {
    const shift = await this.prisma.shift.findUnique({
      where: { id },
      include: SHIFT_INCLUDE,
    });
    if (!shift) throw new NotFoundException('Shift not found');
    assertBranchAccess(user, shift.organizationId, shift.branchId);

    const data = this.buildUpdatePayload(shift, input);
    const updated = await this.prisma.shift.update({
      where: { id },
      data,
      include: SHIFT_INCLUDE,
    });

    await this.audit.record({
      organizationId: shift.organizationId,
      branchId: shift.branchId,
      ...auditActor(user),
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
    return toShiftDto(updated);
  }

  private buildUpdatePayload(
    shift: {
      startMinute: number;
      endMinute: number;
      effectiveFrom: Date;
      effectiveTo: Date | null;
    },
    input: UpdateShiftInput,
  ): Prisma.ShiftUpdateInput {
    const startMinute = input.startMinute ?? shift.startMinute;
    const endMinute = input.endMinute ?? shift.endMinute;
    if (startMinute === endMinute) {
      throw new BadRequestException('Start and end times must differ');
    }

    const effectiveFrom = input.effectiveFrom
      ? toDate(input.effectiveFrom)
      : shift.effectiveFrom;
    const effectiveTo =
      input.effectiveTo === null
        ? null
        : input.effectiveTo
          ? toDate(input.effectiveTo)
          : shift.effectiveTo;
    if (effectiveTo && effectiveTo.getTime() < effectiveFrom.getTime()) {
      throw new BadRequestException(
        'Effective end must be on or after the start',
      );
    }

    return {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.startMinute !== undefined ? { startMinute } : {}),
      ...(input.endMinute !== undefined ? { endMinute } : {}),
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
      ...(input.effectiveFrom !== undefined ? { effectiveFrom } : {}),
      ...(input.effectiveTo !== undefined ? { effectiveTo } : {}),
    };
  }
}
