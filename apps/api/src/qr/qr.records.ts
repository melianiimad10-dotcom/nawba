import { Prisma } from '@prisma/client';
import type {
  QrScanAction,
  QrScanDto,
  QrScanResponse,
  QrScanResult,
} from '@nawba/shared';

export const EMPLOYEE_SELECT = {
  id: true,
  organizationId: true,
  branchId: true,
  fullName: true,
  employeeNumber: true,
  status: true,
} satisfies Prisma.EmployeeSelect;

export type QrEmployeeRecord = Prisma.EmployeeGetPayload<{
  select: typeof EMPLOYEE_SELECT;
}>;

export const SCAN_INCLUDE = {
  employee: { select: { fullName: true, employeeNumber: true } },
  branch: { select: { name: true } },
} satisfies Prisma.AttendanceQrScanInclude;

export type QrScanRecord = Prisma.AttendanceQrScanGetPayload<{
  include: typeof SCAN_INCLUDE;
}>;

export const DUPLICATE_WINDOW_MS = 60_000;

export class QrConflictError extends Error {}

export function toQrScanResponse(
  scan: QrScanRecord,
  reconciled: boolean,
): QrScanResponse {
  return {
    scanId: scan.id,
    result: scan.result as QrScanResult,
    action: scan.action as QrScanAction | null,
    eventId: scan.eventId,
    occurredAt: scan.occurredAt.toISOString(),
    reconciled,
  };
}

export function toQrScanDto(scan: QrScanRecord): QrScanDto {
  return {
    id: scan.id,
    employeeId: scan.employeeId,
    employeeName: scan.employee.fullName,
    employeeNumber: scan.employee.employeeNumber,
    branchId: scan.branchId,
    branchName: scan.branch?.name ?? null,
    action: scan.action as QrScanAction | null,
    result: scan.result as QrScanResult,
    reason: scan.reason,
    eventId: scan.eventId,
    occurredAt: scan.occurredAt.toISOString(),
  };
}
