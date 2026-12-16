import { z } from 'zod';

export const payrollMonth = z.string().regex(/^2026-(0[1-9]|1[0-2])$/);
const money = z.number().int().min(0).max(1_000_000_000);
export const payrollDraft = z
  .object({
    employeeId: z.guid(),
    month: payrollMonth,
    revision: z.number().int().nonnegative(),
    base: money.min(2_400_000),
    bonus: money,
    absence: money,
    advance: money,
    premium: z.number().int().min(50).max(500),
    relief: z.boolean(),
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
}
