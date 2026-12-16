import { Module } from '@nestjs/common';
import { LeaveDecisionsService } from './leave-decisions.service';
import { LeaveController } from './leave.controller';
import { LeaveService } from './leave.service';

@Module({
  controllers: [LeaveController],
  providers: [LeaveService, LeaveDecisionsService],
  exports: [LeaveService],
})
export class LeaveModule {}
