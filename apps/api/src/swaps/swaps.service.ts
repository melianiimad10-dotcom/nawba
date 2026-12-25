import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  addRotaDays,
  swapDays,
  SWAP_MAX_DAYS_AHEAD,
  type AnswerSwapInput,
  type CreateSwapInput,
  type PreviewSwapInput,
  type SwapColleagueDto,
  type SwapDay,
  type SwapDto,
  type SwapPeriodQuery,
  type SwapPreviewDto,
} from '@nawba/shared';
import { organizationTimeZone } from '../attendance/attendance.records';
import { todayInTimeZone } from '../attendance/attendance.time';
import { auditScope } from '../audit/audit.service';
import type { AuthUser } from '../common/auth/auth-user';
import { requireRequestEmployee } from '../common/request-access';
import { PrismaService } from '../prisma/prisma.service';
import { toDate } from '../shifts/shifts.records';
import { managedBranch, managesBranch, sideOf, visibleProblems } from './swaps.access';
import { SwapNotices } from './swaps.notices';
import {
  agreedDays,
  checkSwap,
  isOpen,
  loadPeople,
  OPEN_STATUSES,
  SWAP_INCLUDE,
  swapPeriod,
  type LoadedPerson,
  type SwapRecord,
} from './swaps.records';

const OWN_LIMIT = 50;
const WAITING_LIMIT = 100;

/** Requests between two colleagues. The manager's decision is a separate service. */
@Injectable()
export class SwapsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notices: SwapNotices,
  ) {}

  /** Colleagues of the caller's own branch: a name and a shift name per date. */
  async colleagues(period: SwapPeriodQuery, user: AuthUser): Promise<SwapColleagueDto[]> {
    const me = await requireRequestEmployee(this.prisma, user);
    await this.requireDates(period, user.organizationId);
    const rows = await this.prisma.employee.findMany({
      where: { ...colleagueScope(me), id: { not: me.id } },
      select: { id: true },
      orderBy: { fullName: 'asc' },
    });
    const ids = rows.map(({ id }) => id);
    const people = await loadPeople(this.prisma, me.organizationId, ids, period);
    return ids.flatMap((id) => {
      const person = people.get(id);
      if (!person) return [];
      const days = swapDays({ requester: person, colleague: person }, period);
      return {
        id,
        name: person.name,
        days: days.map(({ date, requester }) => ({
          date,
          shiftName: requester?.name ?? null,
        })),
      };
    });
  }

  /** Shows the exchange and its problems without writing anything. */
  async preview(input: PreviewSwapInput, user: AuthUser): Promise<SwapPreviewDto> {
    const { swap, today } = await this.prepare(input, user);
    const people = await loadPeople(
      this.prisma,
      user.organizationId,
      [swap.requesterId, swap.colleagueId],
      input,
    );
    const { days, problems } = checkSwap(people, swap, input, today);
    const manages = managesBranch(user, swap.branchId);
    return { days, problems: visibleProblems(problems, 'requester', manages) };
  }

  /** Asks the colleague. Refused when a rule already forbids the exchange. */
  async create(input: CreateSwapInput, user: AuthUser): Promise<SwapDto> {
    const { swap, today } = await this.prepare(input, user);
    const { organizationId } = user;
    const created = await this.prisma.$transaction(async (tx) => {
      // Two requests sent together must not both be accepted for the same days.
      await tx.$queryRaw`SELECT id FROM employees WHERE id = ${swap.requesterId}::uuid FOR UPDATE`;
      const open = await tx.shiftSwap.count({
        where: {
          requesterId: swap.requesterId,
          status: { in: [...OPEN_STATUSES] },
          fromDate: { lte: toDate(input.to) },
          toDate: { gte: toDate(input.from) },
        },
      });
      if (open > 0) throw new ConflictException('A request already covers these days');
      const ids = [swap.requesterId, swap.colleagueId];
      const people = await loadPeople(tx, organizationId, ids, input);
      const { days, problems } = checkSwap(people, swap, input, today);
      if (problems.length > 0) throw new ConflictException('This exchange is not possible');
      const record = await tx.shiftSwap.create({
        data: {
          organizationId,
          ...swap,
          fromDate: toDate(input.from),
          toDate: toDate(input.to),
          reason: input.reason,
        },
      });
      await tx.auditLog.create({
        data: {
          ...auditScope(user, organizationId, swap.branchId),
          action: 'swap.requested',
          entityType: 'shift_swap',
          entityId: record.id,
          reason: input.reason,
          after: {
            ...swap,
            from: input.from,
            to: input.to,
            days: days as unknown as Prisma.InputJsonValue,
          },
        },
      });
      return record;
    });
    await this.notices.toEmployees(created, [created.colleagueId], 'swap.requested');
    return this.one(created.id, user);
  }

  /** The colleague agrees or not. Agreeing again checks every rule. */
  async answer(id: string, { answer }: AnswerSwapInput, user: AuthUser): Promise<SwapDto> {
    const swap = await this.requireSwap(id, user);
    if (sideOf(user, swap) !== 'colleague') {
      throw new ForbiddenException('Only the colleague can answer');
    }
    await requireRequestEmployee(this.prisma, user);
    const accepted = answer === 'accepted';
    if (accepted && swap.status === 'waiting_colleague') {
      const [current] = await this.describe([swap], user);
      if (current.problems.length > 0) {
        throw new ConflictException('This exchange is not possible any more');
      }
    }
    const { count } = await this.prisma.shiftSwap.updateMany({
      where: { id, status: 'waiting_colleague' },
      data: { status: accepted ? 'waiting_manager' : 'declined', answeredAt: new Date() },
    });
    if (count !== 1) throw new ConflictException('This request is not waiting any more');
    await this.notices.toEmployees(
      swap,
      [swap.requesterId],
      accepted ? 'swap.accepted' : 'swap.declined',
    );
    if (accepted) await this.notices.toManagers(swap);
    return this.one(id, user);
  }

  async cancel(id: string, user: AuthUser): Promise<SwapDto> {
    const swap = await this.requireSwap(id, user);
    if (sideOf(user, swap) !== 'requester') {
      throw new ForbiddenException('Only the requester can cancel');
    }
    const { count } = await this.prisma.shiftSwap.updateMany({
      where: { id, status: { in: [...OPEN_STATUSES] } },
      data: { status: 'cancelled' },
    });
    if (count !== 1) throw new ConflictException('This request is already closed');
    await this.notices.toEmployees(swap, [swap.colleagueId], 'swap.cancelled');
    return this.one(id, user);
  }

  /** The caller's own swaps, and for a manager those waiting for a decision. */
  async list(user: AuthUser): Promise<SwapDto[]> {
    const { organizationId, employeeId } = user;
    const branchId = managedBranch(user);
    const [own, waiting] = await Promise.all([
      employeeId
        ? this.prisma.shiftSwap.findMany({
            where: {
              organizationId,
              OR: [{ requesterId: employeeId }, { colleagueId: employeeId }],
            },
            include: SWAP_INCLUDE,
            orderBy: { createdAt: 'desc' },
            take: OWN_LIMIT,
          })
        : [],
      branchId === null
        ? []
        : this.prisma.shiftSwap.findMany({
            where: { organizationId, branchId, status: 'waiting_manager' },
            include: SWAP_INCLUDE,
            orderBy: { createdAt: 'asc' },
            take: WAITING_LIMIT,
          }),
    ]);
    const mine = new Set(own.map(({ id }) => id));
    return this.describe([...waiting.filter(({ id }) => !mine.has(id)), ...own], user);
  }

  /** One swap, for someone who takes part in it or manages its branch. */
  async one(id: string, user: AuthUser): Promise<SwapDto> {
    const [swap] = await this.describe([await this.requireSwap(id, user)], user);
    return swap;
  }

  /** The same answer whether the swap is unknown or not the caller's business. */
  async requireSwap(id: string, user: AuthUser): Promise<SwapRecord> {
    const swap = await this.prisma.shiftSwap.findFirst({
      where: { id, organizationId: user.organizationId },
      include: SWAP_INCLUDE,
    });
    if (!swap || (!sideOf(user, swap) && !managesBranch(user, swap.branchId))) {
      throw new NotFoundException('Request not found');
    }
    return swap;
  }

  private async describe(swaps: SwapRecord[], user: AuthUser): Promise<SwapDto[]> {
    if (swaps.length === 0) return [];
    const open = swaps.filter(({ status }) => isOpen(status));
    const [agreed, today, people] = await Promise.all([
      agreedDays(
        this.prisma,
        swaps.map(({ id }) => id),
      ),
      this.today(user.organizationId),
      this.loadAll(open, user.organizationId),
    ]);
    return swaps.map((swap) => {
      const days = agreed.get(swap.id) ?? [];
      const problems = isOpen(swap.status)
        ? checkSwap(people, swap, swapPeriod(swap), today, days).problems
        : [];
      return toSwapDto(swap, days, problems, user);
    });
  }

  private loadAll(
    swaps: SwapRecord[],
    organizationId: string,
  ): Promise<Map<string, LoadedPerson>> {
    if (swaps.length === 0) return Promise.resolve(new Map());
    const periods = swaps.map(swapPeriod);
    const ids = swaps.flatMap(({ requesterId, colleagueId }) => [requesterId, colleagueId]);
    return loadPeople(this.prisma, organizationId, [...new Set(ids)], {
      from: periods.map(({ from }) => from).sort()[0],
      to: periods.map(({ to }) => to).sort()[periods.length - 1],
    });
  }

  private async prepare(input: PreviewSwapInput, user: AuthUser) {
    const me = await requireRequestEmployee(this.prisma, user);
    const today = await this.requireDates(input, user.organizationId);
    const colleague = await this.prisma.employee.findFirst({
      where: { AND: [colleagueScope(me), { id: input.colleagueId }, { id: { not: me.id } }] },
      select: { id: true },
    });
    if (!colleague) throw new NotFoundException('Colleague not found');
    return {
      today,
      swap: { branchId: me.branchId, requesterId: me.id, colleagueId: colleague.id },
    };
  }

  private async requireDates(period: SwapPeriodQuery, organizationId: string) {
    const today = await this.today(organizationId);
    if (period.from <= today || period.from > addRotaDays(today, SWAP_MAX_DAYS_AHEAD)) {
      throw new BadRequestException('The exchange must start within 90 days');
    }
    return today;
  }

  private async today(organizationId: string): Promise<string> {
    return todayInTimeZone(await organizationTimeZone(this.prisma, organizationId));
  }
}

/** Active people of one branch who have an account to answer with. */
function colleagueScope(me: { organizationId: string; branchId: string }) {
  return {
    organizationId: me.organizationId,
    branchId: me.branchId,
    status: 'active',
    user: { is: { status: 'active' } },
  } satisfies Prisma.EmployeeWhereInput;
}

function toSwapDto(
  swap: SwapRecord,
  days: SwapDay[],
  problems: ReturnType<typeof checkSwap>['problems'],
  user: AuthUser,
): SwapDto {
  const mySide = sideOf(user, swap);
  const manages = managesBranch(user, swap.branchId);
  return {
    id: swap.id,
    status: swap.status,
    ...swapPeriod(swap),
    reason: swap.reason,
    branchName: swap.branch.name,
    requesterName: swap.requester.fullName,
    colleagueName: swap.colleague.fullName,
    days,
    problems: visibleProblems(problems, mySide, manages),
    mySide,
    canAnswer: mySide === 'colleague' && swap.status === 'waiting_colleague',
    canCancel: mySide === 'requester' && isOpen(swap.status),
    canDecide: manages && !mySide && swap.status === 'waiting_manager',
    decidedByName: swap.decidedBy?.fullName ?? null,
    decisionNote: swap.decisionNote,
    createdAt: swap.createdAt.toISOString(),
  };
}
