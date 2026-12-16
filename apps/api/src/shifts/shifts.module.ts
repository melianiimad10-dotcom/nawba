import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { ShiftAssignmentsService } from './shift-assignments.service';
import { ShiftsController } from './shifts.controller';
import { ShiftsService } from './shifts.service';

@Module({
  imports: [AuditModule],
  controllers: [ShiftsController],
  providers: [ShiftsService, ShiftAssignmentsService],
  exports: [ShiftsService],
})
export class ShiftsModule {}
