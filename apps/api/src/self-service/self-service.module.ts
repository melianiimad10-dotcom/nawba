import { Module } from '@nestjs/common';
import { AttendanceModule } from '../attendance/attendance.module';
import { SelfServiceController } from './self-service.controller';
import { SelfServiceService } from './self-service.service';

@Module({
  imports: [AttendanceModule],
  controllers: [SelfServiceController],
  providers: [SelfServiceService],
})
export class SelfServiceModule {}
