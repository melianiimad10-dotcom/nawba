import { Module } from '@nestjs/common';
import { CameraMedia } from './camera.media';
import { CameraSecrets } from './camera.secrets';
import { CameraSweepService } from './camera-sweep.service';
import { CameraViewsService } from './camera-views.service';
import { CamerasController } from './cameras.controller';
import { CamerasService } from './cameras.service';
import { MediaAuthController } from './media-auth.controller';
import { MediaAuthService } from './media-auth.service';
import { MediaClient } from './media.client';

/** Live cameras: a separate subsystem that never touches attendance data. */
@Module({
  controllers: [CamerasController, MediaAuthController],
  providers: [
    CamerasService,
    CameraViewsService,
    CameraSweepService,
    CameraMedia,
    CameraSecrets,
    MediaClient,
    MediaAuthService,
  ],
  exports: [MediaClient],
})
export class CamerasModule {}
