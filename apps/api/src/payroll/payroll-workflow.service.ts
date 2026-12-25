import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  completeSnapshot,
  resolvePayrollRules,
  type PayableEmploymentType,
  type PayrollDraft,
  type PayslipSnapshot,
} from '@nawba/shared';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../common/auth';
import { PrismaService } from '../prisma/prisma.service';
import { calculatePay } from './calculation';
import {
  employeeDays,
  isoDay,
  monthRange,
  payableIn,
  payrollChanged,
  readSnapshot,
} from './payroll.common';

/** Draft → approved → paid. The database keeps a copy of every step. */
@Injectable()
export class PayrollWorkflowService {
  constructor(private readonly db: PrismaService) {}

  /** Creates (revision 0) or replaces the draft of one employee's month. */
  async saveDraft(input: PayrollDraft, user: AuthUser) {
    const { organizationId, userId } = user;
    const { employeeId, month, revision } = input;
    const snapshot = await this.buildSnapshot(input, organizationId);
    const data = {
      snapshot: snapshot as unknown as Prisma.InputJsonObject,
      preparedBy: userId,
    };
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
          throw payrollChanged();
        throw error;
      }
    }
    const result = await this.db.payrollSlip.updateMany({
      where: { employeeId, month, organizationId, revision, status: 'draft' },
      data: { ...data, revision: { increment: 1 } },
    });
    if (!result.count) throw payrollChanged();
    return { saved: true };
  }

  /** Freezes a draft, provided the facts it was calculated from still hold. */
  async approve(id: string, revision: number, user: AuthUser) {
    const { organizationId, userId } = user;
    const where = { id, organizationId, revision, status: 'draft' };
    const draft = await this.db.payrollSlip.findFirst({
      where,
      select: {
        employeeId: true,
        snapshot: true,
        month: true,
        employee: { select: { employmentType: true, startDate: true } },
      },
    });
    if (!draft) throw payrollChanged();
    const snapshot = readSnapshot(draft.snapshot);
    await this.assertSameOvertime(draft, snapshot, organizationId);
    this.assertSameEmployment(draft, snapshot);
    const result = await this.db.payrollSlip.updateMany({
      where,
      data: {
        status: 'approved',
        revision: { increment: 1 },
        approvedAt: new Date(),
        approvedBy: userId,
      },
    });
    if (!result.count) throw payrollChanged();
    return { approved: true };
  }

  /** Records the payment of an approved payslip. */
  async pay(id: string, revision: number, reference: string, user: AuthUser) {
    const { organizationId, userId } = user;
    const result = await this.db.payrollSlip.updateMany({
      where: { id, organizationId, revision, status: 'approved' },
      data: {
        status: 'paid',
        revision: { increment: 1 },
        paidAt: new Date(),
        paidBy: userId,
        reference,
      },
    });
    if (!result.count) throw payrollChanged();
    return { paid: true };
  }

  private async buildSnapshot(
    input: PayrollDraft,
    organizationId: string,
  ): Promise<PayslipSnapshot> {
    const { employeeId, month } = input;
    const employee = await this.db.employee.findFirst({
      where: { id: employeeId, ...payableIn(organizationId, month) },
      select: {
        fullName: true,
        employeeNumber: true,
        employmentType: true,
        startDate: true,
        organization: { select: { name: true } },
        overtimeRequests: {
          where: { status: 'approved', date: monthRange(month) },
          select: { minutes: true },
        },
      },
    });
    if (!employee) throw new NotFoundException();
    if (employee.employmentType === 'full_time' && input.workRate !== 100)
      throw new BadRequestException('A full-time employee has a 100% work rate');
    const minutes = employee.overtimeRequests.reduce(
      (sum, request) => sum + request.minutes,
      0,
    );
    const days = employeeDays(month, employee.startDate);
    const pay = calculatePay(input, minutes, days);
    const { rules, confirmed } = resolvePayrollRules(month);
    return {
      rules: rules.id,
      rulesConfirmed: confirmed,
      name: employee.fullName,
      number: employee.employeeNumber,
      employer: employee.organization.name,
      month,
      startDate: isoDay(employee.startDate),
      employmentType: employee.employmentType as PayableEmploymentType,
      base: input.base,
      bonus: input.bonus,
      absence: input.absence,
      advance: input.advance,
      premium: input.premium,
      relief: input.relief,
      workRate: input.workRate,
      ...days,
      ...pay,
    };
  }

  private async assertSameOvertime(
    draft: { employeeId: string; month: string },
    snapshot: PayslipSnapshot,
    organizationId: string,
  ) {
    const hours = await this.db.overtimeRequest.aggregate({
      where: {
        employeeId: draft.employeeId,
        organizationId,
        date: monthRange(draft.month),
        status: 'approved',
      },
      _sum: { minutes: true },
    });
    if ((hours._sum.minutes ?? 0) !== snapshot.minutes)
      throw new ConflictException(
        'Approved overtime changed. Recalculate the draft before approval.',
      );
  }

  /** The employee file may have been corrected since the draft was saved. */
  private assertSameEmployment(
    draft: {
      month: string;
      employee: { employmentType: string; startDate: Date };
    },
    snapshot: PayslipSnapshot,
  ) {
    const stored = completeSnapshot(snapshot);
    const { paidDays, daysInMonth } = employeeDays(
      draft.month,
      draft.employee.startDate,
    );
    const sameShare =
      stored.paidDays * daysInMonth === paidDays * stored.daysInMonth;
    if (stored.employmentType !== draft.employee.employmentType || !sameShare)
      throw new ConflictException(
        'Employment type or start date changed. Recalculate the draft before approval.',
      );
  }
}
