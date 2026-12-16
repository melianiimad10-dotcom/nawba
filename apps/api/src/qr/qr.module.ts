import { Module } from '@nestjs/common';
import { AttendanceModule } from '../attendance/attendance.module';
import { QrController } from './qr.controller';
import { QrScanListService } from './qr-scan-list.service';
import { QrScanService } from './qr-scan.service';
import { QrService } from './qr.service';
import { QrTokenService } from './qr-token.service';

@Module({
  imports: [AttendanceModule],
  controllers: [QrController],
  providers: [
    QrService,
    QrTokenService,
    QrScanService,
    QrScanListService,
  ],
  exports: [QrService, QrTokenService],
})
export class QrModule {}
