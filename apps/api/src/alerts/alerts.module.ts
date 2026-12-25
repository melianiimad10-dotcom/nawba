import { Module, RequestMethod, type MiddlewareConsumer, type NestModule } from '@nestjs/common';
import { AlertsController } from './alerts.controller';
import { AlertsService } from './alerts.service';
import { DeviceMarkMiddleware } from './device-mark';

/** The three routes on which people punch for themselves. */
const PUNCH_ROUTES = ['me/attendance/events', 'attendance/qr/scan', 'attendance/nfc/scan'];

@Module({
  controllers: [AlertsController],
  providers: [AlertsService],
})
export class AlertsModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(DeviceMarkMiddleware)
      .forRoutes(...PUNCH_ROUTES.map((path) => ({ path, method: RequestMethod.POST })));
  }
}
