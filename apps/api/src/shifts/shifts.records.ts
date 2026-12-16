import { Prisma } from '@prisma/client';
import type {
  ShiftAssignmentDto,
  ShiftDto,
} from '@nawba/shared';

export const SHIFT_INCLUDE = {
  branch: { select: { name: true } },
  _count: { select: { assignments: true } },
} satisfies Prisma.ShiftInclude;

export type ShiftRecord = Prisma.ShiftGetPayload<{
  include: typeof SHIFT_INCLUDE;
}>;

export const ASSIGNMENT_INCLUDE = {
  employee: { select: { fullName: true, employeeNumber: true } },
  branch: { select: { name: true } },
  shift: { select: { name: true } },
} satisfies Prisma.ShiftAssignmentInclude;

export type AssignmentRecord = Prisma.ShiftAssignmentGetPayload<{
  include: typeof ASSIGNMENT_INCLUDE;
}>;

export function toDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

export function toIsoDate(value: Date | null): string | null {
  return value ? value.toISOString().slice(0, 10) : null;
}

export function toShiftDto(shift: ShiftRecord): ShiftDto {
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
    effectiveFrom: toIsoDate(shift.effectiveFrom) ?? '',
    effectiveTo: toIsoDate(shift.effectiveTo),
    assignmentCount: shift._count.assignments,
    createdAt: shift.createdAt.toISOString(),
    updatedAt: shift.updatedAt.toISOString(),
  };
}

export function toAssignmentDto(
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
      toIsoDate(assignment.effectiveFrom) ?? '',
    effectiveTo: toIsoDate(assignment.effectiveTo),
    createdAt: assignment.createdAt.toISOString(),
  };
}
