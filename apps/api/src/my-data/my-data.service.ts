import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  MY_DATA_FORMAT,
  MY_DATA_NOTES,
  MY_DATA_TEXT,
  MY_DATA_VERSION,
  type ExportMyDataInput,
  type MyDataDocument,
  type MyDataLocale,
  type MyDataPart,
  type MyDataPartName,
} from '@nawba/shared';
import { compare } from 'bcryptjs';
import { auditActor } from '../audit/audit.service';
import { LoginAttemptsService } from '../auth/login-attempts.service';
import type { AuthUser } from '../common/auth';
import { LedgerSigner } from '../ledger/ledger.signer';
import { PrismaService } from '../prisma/prisma.service';
import {
  readAccount,
  readDevices,
  readEmployee,
  readNotifications,
  readPasswordResets,
} from './my-data.account';
import {
  readActivity,
  readCameraViews,
  readFileViews,
  readOpenedFiles,
} from './my-data.activity';
import { readDays, readEvents, readScans, readShifts } from './my-data.attendance';
import { People, type Db, type Owner, type PartRows } from './my-data.reader';
import { readHrRecords, readPayslips } from './my-data.records';
import {
  readAbsences,
  readBalances,
  readCorrections,
  readLeave,
  readOvertime,
  readSwaps,
} from './my-data.requests';

const EXPORT_TIMEOUT_MS = 60_000;

/** Adds the title, the description and what was cut, if anything. */
export function toPart<Item>(
  name: MyDataPartName,
  locale: MyDataLocale,
  { total, items }: PartRows<Item>,
): MyDataPart<Item> {
  const [title, description] = MY_DATA_TEXT[locale][name];
  const included = items.length;
  return { title, description, total, included, complete: included >= total, items };
}

/** Builds the copy of everything stored about the caller, and only them. */
@Injectable()
export class MyDataService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly attempts: LoginAttemptsService,
    private readonly signer: LedgerSigner,
  ) {}

  async export(
    user: AuthUser,
    { password, locale }: ExportMyDataInput,
  ): Promise<MyDataDocument> {
    const owner = await this.requireOwner(user);
    await this.requirePassword(owner.userId, password);
    // One snapshot for every part, and no copy without its audit entry.
    return this.prisma.$transaction(
      async (tx) => {
        await tx.auditLog.create({
          data: {
            organizationId: owner.organizationId,
            branchId: user.branchId,
            ...auditActor(user),
            action: 'my_data.exported',
            entityType: 'user',
            entityId: owner.userId,
          },
        });
        return this.build(tx, owner, locale);
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
        timeout: EXPORT_TIMEOUT_MS,
      },
    );
  }

  private async requireOwner(user: AuthUser): Promise<Owner> {
    const { userId, organizationId, employeeId, sessionId } = user;
    if (!employeeId) throw new ForbiddenException('Employee account is not linked');
    const employee = await this.prisma.employee.findFirst({
      where: { id: employeeId, organizationId },
      select: { id: true },
    });
    if (!employee) throw new ForbiddenException('Employee access denied');
    return { userId, organizationId, employeeId, sessionId };
  }

  /** A wrong password counts like a failed sign-in and can lock the account. */
  private async requirePassword(userId: string, password: string): Promise<void> {
    const { passwordHash } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { passwordHash: true },
    });
    if (!(await this.attempts.reserve(userId))) {
      throw new HttpException(
        'Too many attempts. Try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (!(await compare(password, passwordHash))) {
      throw new BadRequestException('Current password is incorrect');
    }
    await this.attempts.release(userId);
  }

  private async build(
    db: Db,
    owner: Owner,
    locale: MyDataLocale,
  ): Promise<MyDataDocument> {
    const people = new People(db, owner.userId);
    const part = async <Item>(name: MyDataPartName, rows: Promise<PartRows<Item>>) =>
      toPart(name, locale, await rows);
    const organization = await db.organization.findUniqueOrThrow({
      where: { id: owner.organizationId },
      select: { name: true, timezone: true },
    });
    // One after the other: a transaction uses a single connection.
    const parts: MyDataDocument['parts'] = {
      account: await part('account', readAccount(db, owner)),
      employee: await part('employee', readEmployee(db, owner)),
      attendanceEvents: await part(
        'attendanceEvents',
        readEvents(db, owner, people, this.signer),
      ),
      attendanceDays: await part('attendanceDays', readDays(db, owner)),
      corrections: await part('corrections', readCorrections(db, owner, people)),
      qrScans: await part('qrScans', readScans(db, owner)),
      shifts: await part('shifts', readShifts(db, owner)),
      shiftSwaps: await part('shiftSwaps', readSwaps(db, owner, people)),
      absences: await part('absences', readAbsences(db, owner, people)),
      leaveRequests: await part('leaveRequests', readLeave(db, owner, people)),
      leaveBalances: await part('leaveBalances', readBalances(db, owner)),
      overtime: await part('overtime', readOvertime(db, owner, people)),
      payslips: await part('payslips', readPayslips(db, owner, people)),
      hrRecords: await part('hrRecords', readHrRecords(db, owner)),
      notifications: await part('notifications', readNotifications(db, owner)),
      devices: await part('devices', readDevices(db, owner)),
      passwordResets: await part('passwordResets', readPasswordResets(db, owner)),
      fileViews: await part('fileViews', readFileViews(db, owner)),
      filesOpenedByMe: await part('filesOpenedByMe', readOpenedFiles(db, owner)),
      camerasWatchedByMe: await part('camerasWatchedByMe', readCameraViews(db, owner)),
      activity: await part('activity', readActivity(db, owner)),
    };
    return {
      format: MY_DATA_FORMAT,
      version: MY_DATA_VERSION,
      generatedAt: new Date().toISOString(),
      organization,
      complete: Object.values(parts).every(({ complete }) => complete),
      notes: MY_DATA_NOTES[locale],
      parts,
    };
  }
}
