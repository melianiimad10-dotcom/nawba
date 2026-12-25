import { Module } from '@nestjs/common';
import { FileViewRecorder } from './file-view-recorder.service';
import { FileViewsController } from './file-views.controller';
import { FileViewsService } from './file-views.service';

/** Register of who opened an employee's file. */
@Module({
  controllers: [FileViewsController],
  providers: [FileViewRecorder, FileViewsService],
  exports: [FileViewRecorder],
})
export class FileViewsModule {}
