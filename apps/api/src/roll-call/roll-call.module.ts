import { Module } from '@nestjs/common';
import { AbsenceNotesService } from './absence-notes.service';
import { RollCallController } from './roll-call.controller';
import { RollCallService } from './roll-call.service';
import { TimetableService } from './timetable.service';

@Module({
  controllers: [RollCallController],
  providers: [RollCallService, AbsenceNotesService, TimetableService],
})
export class RollCallModule {}
