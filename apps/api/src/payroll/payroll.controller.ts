import {
  Body,
  Get,
  Module,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  payrollDraft,
  payrollMonth,
  type PayrollDraft,
} from '@nawba/shared';
import { z } from 'zod';
import { AttendanceModule } from '../attendance/attendance.module';
import {
  ADMIN_ROLES,
  CurrentUser,
  ProtectedController,
  Roles,
  type AuthUser,
} from '../common/auth';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { FileViewsModule } from '../file-views/file-views.module';
import { PAYROLL_MANAGERS } from './payroll.common';
import { PayrollQueryService } from './payroll-query.service';
import { PayrollWorkflowService } from './payroll-workflow.service';

const revision = z.number().int().positive();
const approval = z.object({ revision }).strict();
const payment = approval.extend({
  reference: z.string().trim().min(1).max(120),
});

/** Payroll routes. Workers only ever reach their own issued payslips. */
@ProtectedController('payroll')
@Roles(...PAYROLL_MANAGERS)
export class PayrollController {
  constructor(
    private readonly queries: PayrollQueryService,
    private readonly workflow: PayrollWorkflowService,
  ) {}

  @Get('mine')
  @Roles(...PAYROLL_MANAGERS, 'employee', 'branch_manager', 'hr_manager')
  mine(@CurrentUser() user: AuthUser) {
    if (!user.employeeId) return [];
    return this.queries.issuedSlips(user.organizationId, user.employeeId);
  }

  @Get('employees/:id')
  employeeSlips(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.queries.employeeSlips(user, id);
  }

  @Get(':id/history')
  revisions(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.queries.revisions(user, id);
  }

  @Get()
  @Roles(...PAYROLL_MANAGERS, 'employee', 'branch_manager', 'hr_manager')
  list(
    @Query('month', new ZodValidationPipe(payrollMonth)) month: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.queries.month(month, user);
  }

  @Post('draft')
  draft(
    @Body(new ZodValidationPipe(payrollDraft)) input: PayrollDraft,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workflow.saveDraft(input, user);
  }

  @Post(':id/approve')
  @Roles(...ADMIN_ROLES)
  approve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(approval)) body: z.infer<typeof approval>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workflow.approve(id, body.revision, user);
  }

  @Post(':id/pay')
  pay(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(payment)) body: z.infer<typeof payment>,
    @CurrentUser() user: AuthUser,
  ) {
    return this.workflow.pay(id, body.revision, body.reference, user);
  }
}

@Module({
  imports: [AttendanceModule, FileViewsModule],
  controllers: [PayrollController],
  providers: [PayrollQueryService, PayrollWorkflowService],
})
export class PayrollModule {}
