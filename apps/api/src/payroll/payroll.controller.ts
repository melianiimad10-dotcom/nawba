import {
  Body,
  ConflictException,
  Get,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  payrollDraft,
  payrollMonth,
  type PayrollDraft,
} from '@nawba/shared';
import { z } from 'zod';
import {
  ADMIN_ROLES,
  CurrentUser,
  ProtectedController,
  Roles,
  type AuthUser,
} from '../common/auth';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { PrismaService } from '../prisma/prisma.service';
import { AttendanceModule } from '../attendance/attendance.module';
import { AttendanceService } from '../attendance/attendance.service';
import { addDays } from '../attendance/attendance.time';
import { calculatePay } from './calculation';

const managers = ['accountant', 'company_admin', 'super_admin'] as const;
const revision = z.number().int().positive();
const approval = z.object({ revision }).strict();
const payment = approval.extend({
  reference: z.string().trim().min(1).max(120),
});
const changed = () =>
  new ConflictException(
    'Payroll changed. Reload and review the current draft.',
  );
function dates(month: string) {
  const start = new Date(month + '-01T00:00:00Z');
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + 1);
  return { gte: start, lt: end };
}

@ProtectedController('payroll')
@Roles(...managers)
export class PayrollController {
  constructor(private readonly db: PrismaService, private readonly attendance: AttendanceService) {}

  @Get('mine')
  @Roles(...managers, 'employee', 'branch_manager', 'hr_manager')
  myHistory(@CurrentUser() user: AuthUser) {
    if (!user.employeeId) return [];
    return this.history(user.organizationId, user.employeeId);
  }

  @Get('employees/:id')
  async employeeHistory(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    const employee = await this.db.employee.findFirst({
      where: { id, organizationId: user.organizationId },
      select: { fullName: true, employeeNumber: true },
    });
    if (!employee) throw new NotFoundException();
    return { employee, slips: await this.history(user.organizationId, id) };
  }

  private history(organizationId: string, employeeId: string) {
    return this.db.payrollSlip.findMany({
      where: { organizationId, employeeId, status: { in: ['approved', 'paid'] } },
      orderBy: { month: 'desc' },
      select: { id: true, month: true, status: true, reference: true, paidAt: true, snapshot: true },
    });
  }

  /** Lists payroll slips for the month and, for managers, eligible full-time employees. */
  @Get()
  @Roles(...managers, 'employee', 'branch_manager', 'hr_manager')
  async list(
    @Query('month', new ZodValidationPipe(payrollMonth)) month: string,
    @CurrentUser() user: AuthUser,
  ) {
    const { organizationId } = user;
    const manager = managers.some((role) => user.roles.includes(role));
    if (!manager && !user.employeeId) {
      return { employees: [], slips: [], previous: [] };
    }
    const slips = await this.db.payrollSlip.findMany({
      where: {
        organizationId,
        month,
        ...(manager
          ? {}
          : {
              employeeId: user.employeeId,
              status: { in: ['approved', 'paid'] },
            }),
      },
      orderBy: { employee: { fullName: 'asc' } },
      select: {
        id: true,
        employeeId: true,
        month: true,
        revision: true,
        status: true,
        reference: true,
        snapshot: true,
      },
    });
    if (!manager) return { employees: [], slips, previous: [] };
    return this.loadManagerPayroll(organizationId, month, slips);
  }

  private async loadManagerPayroll(
    organizationId: string,
    month: string,
    slips: Array<Record<string, unknown>>,
  ) {
    const date = dates(month);
    const previousMonth = new Date(date.gte.getTime() - 1)
      .toISOString()
      .slice(0, 7);
    const approvedLeaveWindow = {
      status: 'approved' as const,
      startDate: { lt: date.lt },
      endDate: { gte: date.gte },
    };
    const [previous, employees] = await Promise.all([
      this.db.payrollSlip.findMany({
        where: {
          organizationId,
          month: previousMonth,
          status: { in: ['approved', 'paid'] },
        },
        select: { employeeId: true, snapshot: true },
      }),
      this.db.employee.findMany({
        where: {
          organizationId,
          employmentType: 'full_time',
          startDate: { lte: date.gte },
        },
        orderBy: { fullName: 'asc' },
        select: {
          id: true,
          fullName: true,
          employeeNumber: true,
          overtimeRequests: {
            where: { status: 'approved', date },
            select: { minutes: true },
          },
          leaveRequests: {
            where: approvedLeaveWindow,
            select: {
              startDate: true,
              endDate: true,
              leaveType: { select: { name: true } },
            },
          },
        },
      }),
    ]);
    const issues = await this.attendance.countPayrollIssues(
      organizationId,
      employees.map((e) => e.id),
      `${month}-01`,
      addDays(date.lt.toISOString().slice(0, 10), -1),
    );
    return {
      employees: employees.map((e) => {
        const attendanceIssues = issues.get(e.id) ?? 0;
        return {
          ...e,
          attendanceIssues,
          _count: { attendanceSessions: attendanceIssues },
        };
      }),
      slips,
      previous,
    };
  }

  @Post('draft')
  async draft(
    @Body(new ZodValidationPipe(payrollDraft)) input: PayrollDraft,
    @CurrentUser() user: AuthUser,
  ) {
    const { organizationId, userId } = user;
    const { employeeId, month, revision, ...amounts } = input;
    const date = dates(month);
    const employee = await this.db.employee.findFirst({
      where: {
        id: employeeId,
        organizationId,
        employmentType: 'full_time',
        startDate: { lte: date.gte },
      },
      select: {
        fullName: true,
        employeeNumber: true,
        organization: { select: { name: true } },
        overtimeRequests: {
          where: { status: 'approved', date },
          select: { minutes: true },
        },
      },
    });
    if (!employee) throw new NotFoundException();
    const minutes = employee.overtimeRequests.reduce(
      (sum, request) => sum + request.minutes,
      0,
    );
    const snapshot = {
      rules: 'DZ-2026-monthly-v1',
      name: employee.fullName,
      number: employee.employeeNumber,
      employer: employee.organization.name,
      ...amounts,
      ...calculatePay(input, minutes),
    };
    const data = { snapshot, preparedBy: userId };
    if (revision === 0) {
      try {
        return await this.db.payrollSlip.create({
          data: { employeeId, month, organizationId, ...data },
          select: { id: true },
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        )
          throw changed();
        throw error;
      }
    }
    const result = await this.db.payrollSlip.updateMany({
      where: { employeeId, month, organizationId, revision, status: 'draft' },
      data: { ...data, revision: { increment: 1 } },
    });
    if (!result.count) throw changed();
    return { saved: true };
  }

  @Post(':id/approve')
  @Roles(...ADMIN_ROLES)
  async approve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(approval)) body: z.infer<typeof approval>,
    @CurrentUser() user: AuthUser,
  ) {
    const draft = await this.db.payrollSlip.findFirst({
      where: {
        id,
        organizationId: user.organizationId,
        revision: body.revision,
        status: 'draft',
      },
      select: { employeeId: true, snapshot: true, month: true },
    });
    if (!draft) throw changed();
    const hours = await this.db.overtimeRequest.aggregate({
      where: {
        employeeId: draft.employeeId,
        organizationId: user.organizationId,
        date: dates(draft.month),
        status: 'approved',
      },
      _sum: { minutes: true },
    });
    const snapshot = draft.snapshot as { minutes: number };
    if ((hours._sum.minutes ?? 0) !== snapshot.minutes) {
      throw new ConflictException(
        'Approved overtime changed. Recalculate the draft before approval.',
      );
    }
    const result = await this.db.payrollSlip.updateMany({
      where: {
        id,
        organizationId: user.organizationId,
        revision: body.revision,
        status: 'draft',
      },
      data: {
        status: 'approved',
        revision: { increment: 1 },
        approvedAt: new Date(),
        approvedBy: user.userId,
      },
    });
    if (!result.count) throw changed();
    return { approved: true };
  }

  @Post(':id/pay')
  async pay(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(payment)) body: z.infer<typeof payment>,
    @CurrentUser() user: AuthUser,
  ) {
    const result = await this.db.payrollSlip.updateMany({
      where: {
        id,
        organizationId: user.organizationId,
        revision: body.revision,
        status: 'approved',
      },
      data: {
        status: 'paid',
        revision: { increment: 1 },
        paidAt: new Date(),
        paidBy: user.userId,
        reference: body.reference,
      },
    });
    if (!result.count) throw changed();
    return { paid: true };
  }
}

@Module({ imports: [AttendanceModule], controllers: [PayrollController] })
export class PayrollModule {}
