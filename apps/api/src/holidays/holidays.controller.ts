import { Delete, Get, Post } from '@nestjs/common';
import {
  addHolidaysSchema,
  HOLIDAY_MANAGER_ROLES,
  holidayQuerySchema,
  type AddHolidaysInput,
  type HolidayQuery,
} from '@nawba/shared';
import {
  ALL_ROLES,
  CurrentUser,
  ProtectedController,
  Roles,
  type AuthUser,
} from '../common/auth';
import { UuidParam, ValidBody, ValidQuery } from '../common/pipes/request-params';
import { HolidaysService } from './holidays.service';

/** Public holidays of the caller's organization, never of another one. */
@ProtectedController('holidays')
export class HolidaysController {
  constructor(private readonly holidays: HolidaysService) {}

  /** GET /api/holidays?year=2026 */
  @Get()
  @Roles(...ALL_ROLES)
  list(
    @ValidQuery(holidayQuerySchema) { year }: HolidayQuery,
    @CurrentUser() user: AuthUser,
  ) {
    return this.holidays.list(year, user);
  }

  /** Adds every day or none. POST /api/holidays */
  @Post()
  @Roles(...HOLIDAY_MANAGER_ROLES)
  add(
    @ValidBody(addHolidaysSchema) input: AddHolidaysInput,
    @CurrentUser() user: AuthUser,
  ) {
    return this.holidays.add(input, user);
  }

  /** Refused once payslips of that month are approved. DELETE /api/holidays/:id */
  @Delete(':id')
  @Roles(...HOLIDAY_MANAGER_ROLES)
  remove(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.holidays.remove(id, user);
  }
}
