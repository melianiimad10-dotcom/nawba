import { Module } from '@nestjs/common';
import { CamerasModule } from '../cameras/cameras.module';
import { SystemController } from './system.controller';
import { SystemService } from './system.service';

@Module({
  imports: [CamerasModule],
  controllers: [SystemController],
  providers: [SystemService],
})
export class SystemModule {}
