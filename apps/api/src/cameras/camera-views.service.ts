import { GoneException, Injectable, NotFoundException } from '@nestjs/common';
import type { CameraAccess, Prisma } from '@prisma/client';
import type {
  CameraAccessDto,
  CameraAccessPage,
  CameraWatch,
  WatchCameraInput,
} from '@nawba/shared';
import type { AuthUser } from '../common/auth';
import { PrismaService } from '../prisma/prisma.service';
import { cameraScope } from './camera.access';
import { CameraMedia } from './camera.media';
import { CamerasService } from './cameras.service';
import { MediaClient } from './media.client';

export const KEEP_ALIVE_SECONDS = 15;
const PAGE_SIZE = 20;
/** The role that explains the access comes first. */
const ROLE_ORDER = ['super_admin', 'company_admin', 'branch_manager'];

const accessInclude = {
  camera: { select: { name: true, zone: true } },
  branch: { select: { name: true } },
  user: {
    select: {
      fullName: true,
      userRoles: { select: { role: { select: { name: true } } } },
    },
  },
} satisfies Prisma.CameraAccessInclude;

type AccessRow = Prisma.CameraAccessGetPayload<{
  include: typeof accessInclude;
}>;

function viewerRole(row: AccessRow): string {
  const names = row.user.userRoles.map(({ role }) => role.name);
  return ROLE_ORDER.find((role) => names.includes(role)) ?? names[0] ?? '';
}

function toDto(row: AccessRow, showName: boolean): CameraAccessDto {
  const { startedAt, endedAt } = row;
  return {
    id: row.id,
    cameraName: row.camera.name,
    zone: row.camera.zone,
    branchName: row.branch.name,
    viewerName: showName ? row.user.fullName : null,
    viewerRole: viewerRole(row),
    purpose: row.purpose,
    startedAt: startedAt.toISOString(),
    endedAt: endedAt?.toISOString() ?? null,
    durationSeconds: endedAt
      ? Math.round((endedAt.getTime() - startedAt.getTime()) / 1000)
      : null,
  };
}

/** Viewings: none starts without a line in the register. */
@Injectable()
export class CameraViewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cameras: CamerasService,
    private readonly media: CameraMedia,
    private readonly client: MediaClient,
  ) {}

  async watch(
    cameraId: string,
    { purpose }: WatchCameraInput,
    user: AuthUser,
  ): Promise<CameraWatch> {
    const camera = await this.cameras.requireUsable(cameraId, user);
    await this.media.open(camera);
    const now = new Date();
    const access = await this.prisma.cameraAccess.create({
      data: {
        organizationId: camera.organizationId,
        branchId: camera.branchId,
        cameraId,
        userId: user.userId,
        purpose,
        startedAt: now,
        lastSeenAt: now,
      },
    });
    return {
      ...this.cameras.stream('read', cameraId, access.id),
      accessId: access.id,
      keepAliveSeconds: KEEP_ALIVE_SECONDS,
    };
  }

  /** Prolongs a viewing, unless it ended or the viewer lost the right to it. */
  async keepAlive(accessId: string, user: AuthUser): Promise<void> {
    const access = await this.requireOwn(accessId, user);
    const camera = await this.prisma.camera.findFirst({
      where: {
        id: access.cameraId,
        enabled: true,
        archivedAt: null,
        ...cameraScope(user),
      },
      select: { id: true },
    });
    if (access.endedAt || !camera) {
      await this.close(access);
      throw new GoneException('This viewing has ended');
    }
    // Another instance, with a clock slightly ahead, may have done it already.
    const now = new Date();
    await this.prisma.cameraAccess.updateMany({
      where: { id: accessId, endedAt: null, lastSeenAt: { lte: now } },
      data: { lastSeenAt: now },
    });
  }

  /** Ends a viewing and its connection. Ending it twice is harmless. */
  async end(accessId: string, user: AuthUser): Promise<void> {
    await this.close(await this.requireOwn(accessId, user));
  }

  /** Register for managers, within the cameras they may watch. */
  register(user: AuthUser, page: number): Promise<CameraAccessPage> {
    return this.page(cameraScope(user), page, true);
  }

  /** Register of the caller's own branch: the role is shown, not the name. */
  async branchRegister(
    user: AuthUser,
    page: number,
  ): Promise<CameraAccessPage> {
    const branchId = await this.ownBranch(user);
    if (!branchId) return { items: [], total: 0, page, pageSize: PAGE_SIZE };
    const { organizationId } = user;
    return this.page({ organizationId, branchId }, page, false);
  }

  private async page(
    where: Prisma.CameraAccessWhereInput,
    page: number,
    showName: boolean,
  ): Promise<CameraAccessPage> {
    const [rows, total] = await Promise.all([
      this.prisma.cameraAccess.findMany({
        where,
        include: accessInclude,
        orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      this.prisma.cameraAccess.count({ where }),
    ]);
    return {
      items: rows.map((row) => toDto(row, showName)),
      total,
      page,
      pageSize: PAGE_SIZE,
    };
  }

  private async ownBranch(user: AuthUser): Promise<string | undefined> {
    if (!user.employeeId) return user.branchId;
    const employee = await this.prisma.employee.findFirst({
      where: { id: user.employeeId, organizationId: user.organizationId },
      select: { branchId: true },
    });
    return employee?.branchId ?? user.branchId;
  }

  private async requireOwn(id: string, user: AuthUser): Promise<CameraAccess> {
    const { userId, organizationId } = user;
    const access = await this.prisma.cameraAccess.findFirst({
      where: { id, userId, organizationId },
    });
    if (!access) throw new NotFoundException('Viewing not found');
    return access;
  }

  private async close(access: CameraAccess): Promise<void> {
    await this.prisma.cameraAccess.updateMany({
      where: { id: access.id, endedAt: null },
      data: { endedAt: new Date() },
    });
    if (!this.client.configured) return;
    try {
      const sessions = await this.client.sessions();
      const own = sessions.filter(({ user }) => user === access.id);
      await Promise.all(own.map(({ id }) => this.client.kick(id)));
    } catch {
      // The viewing is closed: the next sweep cuts what is still connected.
    }
  }
}
