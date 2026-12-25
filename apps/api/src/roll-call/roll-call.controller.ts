import { Get, HttpCode, Post, Put } from '@nestjs/common';
import {
  absenceNoteSchema,
  markPresentSchema,
  rollCallQuerySchema,
  type AbsenceNoteInput,
  type MarkPresentInput,
  type RollCallQuery,
} from '@nawba/shared';
import {
  CurrentUser,
  MANAGER_ROLES,
  ProtectedController,
  Roles,
  type AuthUser,
} from '../common/auth';
import { ValidBody, ValidQuery } from '../common/pipes/request-params';
import { AbsenceNotesService } from './absence-notes.service';
import { RollCallService } from './roll-call.service';
import {
  TimetableService,
  timetableQuerySchema,
  timetableSchema,
  type TimetableInput,
  type TimetableQuery,
} from './timetable.service';

/** "Who is here?" for managers, in their organization or their branch. */
@ProtectedController('roll-call')
@Roles(...MANAGER_ROLES)
export class RollCallController {
  constructor(
    private readonly rollCall: RollCallService,
    private readonly notes: AbsenceNotesService,
    private readonly timetable: TimetableService,
  ) {}

  /** GET /api/roll-call?branchId=&departmentId=&date= Holds absence reasons. */
  @Get()
  read(@ValidQuery(rollCallQuerySchema) query: RollCallQuery, @CurrentUser() user: AuthUser) {
    return this.rollCall.read(query, user);
  }

  /** Manual arrivals, now. POST /api/roll-call/present */
  @Post('present')
  @HttpCode(200)
  markPresent(
    @ValidBody(markPresentSchema) input: MarkPresentInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.rollCall.markPresent(input, user);
  }

  /** PUT /api/roll-call/absence */
  @Put('absence')
  saveNote(@ValidBody(absenceNoteSchema) input: AbsenceNoteInput, @CurrentUser() user: AuthUser) {
    return this.notes.save(input, user);
  }

  /** People without hours and the shifts they could get. GET /api/roll-call/timetable */
  @Get('timetable')
  readTimetable(
    @ValidQuery(timetableQuerySchema) query: TimetableQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.timetable.read(query, user);
  }

  /** POST /api/roll-call/timetable */
  @Post('timetable')
  applyTimetable(
    @ValidBody(timetableSchema) input: TimetableInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.timetable.apply(input, user);
  }
}
