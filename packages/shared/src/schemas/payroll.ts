import { z } from 'zod';

export const FIRST_PAYROLL_MONTH = '2026-01';
export const LAST_PAYROLL_MONTH = '2099-12';
/** A payroll month from 2026-01, the first one with published rules here. */
export const payrollMonth = z
  .string()
  .regex(/^20(2[6-9]|[3-9]\d)-(0[1-9]|1[0-2])$/);
/** Employment types paid as monthly employees. */
export const PAYABLE_EMPLOYMENT_TYPES = ['full_time', 'part_time'] as const;
export type PayableEmploymentType = (typeof PAYABLE_EMPLOYMENT_TYPES)[number];
const money = z.number().int().min(0).max(1_000_000_000);
export const payrollDraft = z
  .object({
    employeeId: z.guid(),
    month: payrollMonth,
    revision: z.number().int().nonnegative(),
    /** Full-time equivalent; the rules file sets the minimum wage. */
    base: money,
    bonus: money,
    absence: money,
    advance: money,
    premium: z.number().int().min(50).max(500),
    relief: z.boolean(),
    /** Percentage of the legal duration; 100 for a full-time employee. */
    workRate: z.number().int().min(50).max(100).default(100),
  })
  .strict();
export type PayrollDraft = z.infer<typeof payrollDraft>;

export interface PayslipSnapshot {
  rules: string;
  name: string;
  number: string;
  employer: string;
  base: number;
  bonus: number;
  absence: number;
  advance: number;
  premium: number;
  relief: boolean;
  minutes: number;
  overtime: number;
  gross: number;
  cnas: number;
  taxable: number;
  irg: number;
  net: number;
  employerContribution: number;
  socialWorks: number;
  // Absent from payslips issued under DZ-2026-monthly-v1.
  month?: string;
  startDate?: string;
  employmentType?: PayableEmploymentType;
  workRate?: number;
  paidDays?: number;
  daysInMonth?: number;
  proratedBase?: number;
  /** False when the month was past the last reviewed one. */
  rulesConfirmed?: boolean;
}
export interface PayslipRecord {
  id: string;
  employeeId: string;
  month: string;
  revision: number;
  status: 'draft' | 'approved' | 'paid';
  reference: string | null;
  snapshot: PayslipSnapshot;
}
export interface PayrollEmployee {
  id: string;
  fullName: string;
  employeeNumber: string;
  employmentType: PayableEmploymentType;
  startDate: string;
  /** Calendar days paid this month, counted by the server. */
  paidDays: number;
  daysInMonth: number;
  overtimeRequests: { minutes: number }[];
  leaveRequests: {
    startDate: string;
    endDate: string;
    leaveType: { name: string };
  }[];
  attendanceIssues: number;
  _count: { attendanceSessions: number };
}
export interface PayrollMonthView {
  slips: PayslipRecord[];
  employees: PayrollEmployee[];
  previous: { employeeId: string; snapshot: PayslipSnapshot }[];
  rules: PayrollRulesStatus;
}

/** Which rules a month uses and whether they were reviewed for it. */
export interface PayrollRulesStatus {
  id: string;
  reviewedThrough: string;
  confirmed: boolean;
}

export interface PayrollChange {
  key: string;
  before: string | number | boolean | null;
  after: string | number | boolean | null;
}

/** One stored version of a payslip, compared with the version before it. */
export interface PayrollRevisionView {
  revision: number;
  status: PayslipRecord['status'];
  createdAt: string;
  actorName: string | null;
  net: number;
  changes: PayrollChange[];
}
