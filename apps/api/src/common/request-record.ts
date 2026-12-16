import type { EmployeeRecordSummary } from '@nawba/shared';

/** Only expose display names and decision metadata from joined account records. */
export function requestMetadata<T extends string>(item: {
  id: string;
  employeeId: string;
  employee: { fullName: string; employeeNumber: string };
  branchId: string;
  branch: { name: string };
  reason: string;
  status: T;
  requestedByUserId: string;
  requestedBy: { fullName: string };
  decidedByUserId: string | null;
  decidedBy: { fullName: string } | null;
  decisionNote: string | null;
  decidedAt: Date | null;
  createdAt: Date;
}) {
  const summary: EmployeeRecordSummary = {
    id: item.id,
    employeeId: item.employeeId,
    employeeName: item.employee.fullName,
    employeeNumber: item.employee.employeeNumber,
    branchId: item.branchId,
    branchName: item.branch.name,
  };
  return {
    ...summary,
    reason: item.reason,
    status: item.status,
    requestedByUserId: item.requestedByUserId,
    requestedByName: item.requestedBy.fullName,
    decidedByUserId: item.decidedByUserId,
    decidedByName: item.decidedBy?.fullName ?? null,
    decisionNote: item.decisionNote,
    decidedAt: item.decidedAt?.toISOString() ?? null,
    createdAt: item.createdAt.toISOString(),
  };
}
