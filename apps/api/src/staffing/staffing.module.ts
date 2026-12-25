import { Module } from '@nestjs/common';
import { FairnessService } from '../shifts/fairness.service';
import { StaffingController } from './staffing.controller';
import { StaffingService } from './staffing.service';

@Module({
  controllers: [StaffingController],
  // FairnessService only reads the database and keeps no state.
  providers: [StaffingService, FairnessService],
})
export class StaffingModule {}
