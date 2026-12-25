import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { FairnessService } from './fairness.service';
import { RotaService } from './rota.service';
import { ShiftAssignmentsService } from './shift-assignments.service';
import { ShiftsController } from './shifts.controller';
import { ShiftsService } from './shifts.service';

@Module({
  imports: [AuditModule],
  controllers: [ShiftsController],
  providers: [ShiftsService, ShiftAssignmentsService, FairnessService, RotaService],
  exports: [ShiftsService],
})
export class ShiftsModule {}
