import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AbsenceNoteInput, RollCallPerson } from '@nawba/shared';
import { auditScope } from '../audit/audit.service';
import { assertBranchAccess } from '../common/auth/access';
import type { AuthUser } from '../common/auth/auth-user';
import { isOwnRecord } from '../common/request-access';
import { PrismaService } from '../prisma/prisma.service';
import { loadPersonDays, lockPerson, organizationDay } from './roll-call.day';
import { rollCallState } from './roll-call.rules';

type Absence = NonNullable<RollCallPerson['absence']>;

const same = (a: Absence, b: Absence) =>
  a.reason === b.reason && a.justified === b.justified && a.note === b.note;

/**
 * The audit log can never be erased and a note may touch somebody's health:
 * it keeps the coarse reason and says whether a text exists, not the text.
 */
const audited = (date: string, { reason, justified, note }: Absence) => ({
  date,
  reason,
  justified,
  hasNote: note !== null,
});

/** Why somebody expected was not there: one note per person and day. */
@Injectable()
export class AbsenceNotesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Writes or changes the note. Refused for anybody who is not missing. */
  async save(input: AbsenceNoteInput, user: AuthUser): Promise<Absence> {
    const { organizationId, userId } = user;
    const { employeeId, date } = input;
    const employee = await this.prisma.employee.findFirst({
      where: { id: employeeId, organizationId },
      select: { branchId: true },
    });
    if (!employee) throw new NotFoundException('Employee not found');
    assertBranchAccess(user, organizationId, employee.branchId);
    if (isOwnRecord(employeeId, user)) {
      throw new ForbiddenException('Someone else must note your absence');
    }
    const absence: Absence = {
      reason: input.reason,
      justified: input.justified,
      note: input.note || null,
    };

    return this.prisma.$transaction(async (tx) => {
      await lockPerson(tx, employeeId);
      const day = await organizationDay(tx, organizationId, date);
      if (day.date > day.today) throw new BadRequestException('This day has not started');
      const personDay = await loadPersonDays(tx, day, [employeeId]);
      if (rollCallState(personDay(employeeId), day, day.now).state !== 'missing') {
        throw new ConflictException('This person is not missing on that day');
      }
      const key = { employeeId_date: { employeeId, date: new Date(date) } };
      const before = await tx.absenceNote.findUnique({ where: key });
      if (before && same(before, absence)) return absence;
      const { id } = await tx.absenceNote.upsert({
        where: key,
        create: { organizationId, employeeId, date: new Date(date), userId, ...absence },
        update: { userId, ...absence },
      });
      await tx.auditLog.create({
        data: {
          ...auditScope(user, organizationId, employee.branchId),
          action: before ? 'absence.changed' : 'absence.noted',
          entityType: 'absence_note',
          entityId: id,
          ...(before ? { before: audited(date, before) } : {}),
          after: audited(date, absence),
        },
      });
      return absence;
    });
  }
}
