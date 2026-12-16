import { requestMetadata } from '../common/request-record';
import { Prisma } from '@prisma/client';
import type { LeaveRequestDto } from '@nawba/shared';

export const LEAVE_INCLUDE = {
  employee: {
    select: { fullName: true, employeeNumber: true },
  },
  branch: { select: { name: true } },
  leaveType: { select: { name: true } },
  requestedBy: { select: { fullName: true } },
  decidedBy: { select: { fullName: true } },
} satisfies Prisma.LeaveRequestInclude;

export type LeaveRecord = Prisma.LeaveRequestGetPayload<{
  include: typeof LEAVE_INCLUDE;
}>;

export function toLeaveDto(item: LeaveRecord): LeaveRequestDto {
  return {
    leaveTypeId: item.leaveTypeId,
    leaveTypeName: item.leaveType.name,
    startDate: item.startDate.toISOString().slice(0, 10),
    endDate: item.endDate.toISOString().slice(0, 10),
    days: item.days,
    ...requestMetadata(item),
  };
}
