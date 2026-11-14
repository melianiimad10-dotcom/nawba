import type {
  AttendanceEventDto,
  AttendanceStatus,
  AttendanceEventType,
} from '../schemas/attendance';
import type { RequestStatus } from '../schemas/correction';

export interface PagedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface MyProfileDto {
  user: {
    id: string;
    email: string;
    fullName: string;
    organizationId: string;
    branchId?: string;
    employeeId?: string;
    roles: string[];
  };
  employee: {
    id: string;
    employeeNumber: string;
    fullName: string;
    email: string | null;
    phone: string | null;
    address: string | null;
    emergencyContactName: string | null;
    emergencyContactPhone: string | null;
    jobTitle: string | null;
    employmentType: string;
    status: string;
    startDate: string;
    branch: { id: string; name: string };
    department: { id: string; name: string } | null;
  } | null;
}

export interface MyAttendanceDayDto {
  date: string;
  status: AttendanceStatus;
  checkInAt: string | null;
  checkOutAt: string | null;
  breakMinutes: number;
  workedMinutes: number;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  events: AttendanceEventDto[];
}

export interface MyAttendanceStatsDto {
  from: string;
  to: string;
  days: number;
  presentDays: number;
  lateDays: number;
  absentDays: number;
  missingCheckoutDays: number;
  totalWorkedMinutes: number;
  totalLateMinutes: number;
  totalEarlyLeaveMinutes: number;
}

export interface CorrectionRequestDto {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeNumber: string;
  branchId: string;
  branchName: string;
  type: AttendanceEventType;
  occurredAt: string;
  reason: string;
  status: RequestStatus;
  requestedByUserId: string;
  requestedByName: string;
  decidedByUserId: string | null;
  decidedByName: string | null;
  decisionNote: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export interface LeaveTypeDto {
  id: string;
  code: string;
  name: string;
  paid: boolean;
  accrualDays: number;
}

export interface LeaveBalanceDto {
  id: string;
  leaveTypeId: string;
  leaveTypeName: string;
  year: number;
  entitledDays: number;
  usedDays: number;
  remainingDays: number;
}

export interface LeaveRequestDto {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeNumber: string;
  branchId: string;
  branchName: string;
  leaveTypeId: string;
  leaveTypeName: string;
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  status: RequestStatus;
  requestedByUserId: string;
  requestedByName: string;
  decidedByUserId: string | null;
  decidedByName: string | null;
  decisionNote: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export interface OvertimeRequestDto {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeNumber: string;
  branchId: string;
  branchName: string;
  date: string;
  minutes: number;
  reason: string;
  status: RequestStatus;
  requestedByUserId: string;
  requestedByName: string;
  decidedByUserId: string | null;
  decidedByName: string | null;
  decisionNote: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export interface NotificationDto {
  id: string;
  kind: string;
  data: Record<string, unknown> | null;
  readAt: string | null;
  createdAt: string;
}

export interface AuditLogDto {
  id: string;
  organizationId: string;
  branchId: string | null;
  actorUserId: string | null;
  actorRole: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  reason: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface AttendanceReportRow {
  employeeId: string;
  employeeName: string;
  employeeNumber: string;
  branchName: string;
  date: string;
  status: AttendanceStatus;
  checkInAt: string | null;
  checkOutAt: string | null;
  workedMinutes: number;
  lateMinutes: number;
  earlyLeaveMinutes: number;
}

export interface AttendanceReport {
  from: string;
  to: string;
  rows: AttendanceReportRow[];
  totals: {
    days: number;
    present: number;
    late: number;
    absent: number;
    missingCheckout: number;
    totalWorkedMinutes: number;
  };
}
