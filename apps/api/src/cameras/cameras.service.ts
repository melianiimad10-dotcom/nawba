import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Camera } from '@prisma/client';
import type {
  CameraDto,
  CameraStream,
  CreateCameraInput,
  UpdateCameraInput,
} from '@nawba/shared';
import { randomUUID } from 'node:crypto';
import { AuditService, auditScope } from '../audit/audit.service';
import type { AuthUser } from '../common/auth';
import { requireBranchInOrganization } from '../common/auth/organization-records';
import { PrismaService } from '../prisma/prisma.service';
import { cameraScope, requireCamera } from './camera.access';
import { normalizeCameraAddress } from './camera.address';
import { CameraMedia } from './camera.media';
import { CameraSecrets, type MediaGrant } from './camera.secrets';
import { MediaClient } from './media.client';

/** Time allowed to connect. The connection itself lasts longer. */
const TOKEN_TTL_MS = 60_000;
const DEFAULT_PUBLIC_URL = '/media';

/** Facts worth keeping in the audit log. The address is never one of them. */
function auditedFields(camera: Camera) {
  const { name, zone, source, noticePosted, enabled } = camera;
  return { name, zone, source, noticePosted, enabled };
}

@Injectable()
export class CamerasService {
  private readonly publicUrl: string;

  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly secrets: CameraSecrets,
    private readonly client: MediaClient,
    private readonly media: CameraMedia,
  ) {
    const configured = config.get<string>('MEDIA_PUBLIC_URL')?.trim();
    this.publicUrl = (configured || DEFAULT_PUBLIC_URL).replace(/\/+$/, '');
  }

  async list(user: AuthUser): Promise<CameraDto[]> {
    const cameras = await this.prisma.camera.findMany({
      where: { archivedAt: null, ...cameraScope(user) },
      orderBy: [{ branch: { name: 'asc' } }, { createdAt: 'asc' }],
    });
    return this.describe(cameras);
  }

  async create(input: CreateCameraInput, user: AuthUser): Promise<CameraDto> {
    const { organizationId } = user;
    await requireBranchInOrganization(
      this.prisma,
      input.branchId,
      organizationId,
    );
    const { url, ...fields } = input;
    const id = randomUUID();
    const camera = await this.prisma.camera.create({
      data: {
        ...fields,
        id,
        organizationId,
        encryptedUrl: url ? this.sealUrl(id, url) : null,
      },
    });
    await this.audit.record({
      ...auditScope(user, organizationId, camera.branchId),
      action: 'camera.created',
      entityType: 'camera',
      entityId: id,
      after: auditedFields(camera),
    });
    return this.describeOne(camera);
  }

  async update(
    id: string,
    input: UpdateCameraInput,
    user: AuthUser,
  ): Promise<CameraDto> {
    const before = await requireCamera(this.prisma, id, user);
    const { url, ...fields } = input;
    if (url && before.source !== 'rtsp') {
      throw new BadRequestException('Only an IP camera has an address');
    }
    const next = { ...before, ...fields };
    if (next.enabled && !next.noticePosted) {
      throw new BadRequestException(
        'People must be informed on site before a camera is enabled',
      );
    }
    const camera = await this.prisma.camera.update({
      where: { id },
      data: {
        ...fields,
        ...(url ? { encryptedUrl: this.sealUrl(id, url) } : {}),
      },
    });
    if (url || !camera.enabled) await this.cutOff(id);
    await this.audit.record({
      ...auditScope(user, camera.organizationId, camera.branchId),
      action: 'camera.updated',
      entityType: 'camera',
      entityId: id,
      before: auditedFields(before),
      after: { ...auditedFields(camera), addressChanged: Boolean(url) },
    });
    return this.describeOne(camera);
  }

  async archive(id: string, user: AuthUser): Promise<void> {
    const before = await requireCamera(this.prisma, id, user);
    const camera = await this.prisma.camera.update({
      where: { id },
      data: { enabled: false, archivedAt: new Date() },
    });
    await this.cutOff(id);
    await this.audit.record({
      ...auditScope(user, camera.organizationId, camera.branchId),
      action: 'camera.archived',
      entityType: 'camera',
      entityId: id,
      before: auditedFields(before),
      after: auditedFields(camera),
    });
  }

  /** Lets an administrator's phone or computer film for a `device` camera. */
  async publish(id: string, user: AuthUser): Promise<CameraStream> {
    const camera = await this.requireUsable(id, user);
    if (camera.source !== 'device') {
      throw new BadRequestException('An IP camera sends its own picture');
    }
    await this.media.open(camera);
    await this.audit.record({
      ...auditScope(user, camera.organizationId, camera.branchId),
      action: 'camera.publish_started',
      entityType: 'camera',
      entityId: id,
    });
    return this.stream('publish', id, id);
  }

  /** A camera that can be connected to now, or the reason why it cannot. */
  async requireUsable(id: string, user: AuthUser): Promise<Camera> {
    const camera = await requireCamera(this.prisma, id, user);
    if (!camera.enabled) throw new ConflictException('Camera is disabled');
    if (!this.client.configured) {
      throw new ServiceUnavailableException('Cameras are not configured');
    }
    return camera;
  }

  /** Signs a permission to connect to one camera, for one action. */
  stream(
    action: MediaGrant['action'],
    cameraId: string,
    subject: string,
  ): CameraStream {
    const path = this.secrets.pathFor(cameraId);
    const expiresAt = new Date(
      Math.floor((Date.now() + TOKEN_TTL_MS) / 1000) * 1000,
    );
    const endpoint = action === 'publish' ? 'whip' : 'whep';
    return {
      url: `${this.publicUrl}/${path}/${endpoint}`,
      token: this.secrets.signToken({ action, path, subject }, expiresAt),
      expiresAt: expiresAt.toISOString(),
    };
  }

  /** Closes the viewings in progress, then the connections behind them. */
  private async cutOff(cameraId: string): Promise<void> {
    await this.prisma.cameraAccess.updateMany({
      where: { cameraId, endedAt: null },
      data: { endedAt: new Date() },
    });
    await this.media.close(cameraId);
  }

  private sealUrl(cameraId: string, url: string): string {
    return this.secrets.encryptUrl(cameraId, normalizeCameraAddress(url));
  }

  private async describeOne(camera: Camera): Promise<CameraDto> {
    const [dto] = await this.describe([camera]);
    return dto;
  }

  private async describe(cameras: Camera[]): Promise<CameraDto[]> {
    const [branches, states] = await Promise.all([
      this.prisma.branch.findMany({
        where: { id: { in: cameras.map(({ branchId }) => branchId) } },
        select: { id: true, name: true },
      }),
      this.media.states(cameras),
    ]);
    const names = new Map(branches.map(({ id, name }) => [id, name]));
    return cameras.map((camera) => ({
      id: camera.id,
      branchId: camera.branchId,
      branchName: names.get(camera.branchId) ?? '',
      name: camera.name,
      zone: camera.zone,
      source: camera.source,
      noticePosted: camera.noticePosted,
      enabled: camera.enabled,
      ...(states.get(camera.id) ?? { status: 'unavailable', viewers: 0 }),
    }));
  }
}
