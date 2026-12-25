import { Injectable } from '@nestjs/common';
import { uuidSchema } from '@nawba/shared';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { CameraSecrets, type MediaAction } from './camera.secrets';

/** Upper bound of one connection, in case the API is no longer there to cut it. */
const MAX_CONNECTION_MS: Record<MediaAction, number> = {
  read: 4 * 3_600_000,
  publish: 24 * 3_600_000,
};

/** What MediaMTX v1.22.1 posts for every action. Other fields are ignored. */
const requestSchema = z.object({
  action: z.string(),
  path: z.string(),
  protocol: z.string(),
  user: z.string(),
  password: z.string(),
});

/** Answers the media server's question: may this client do this? */
@Injectable()
export class MediaAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly secrets: CameraSecrets,
  ) {}

  /** Returns when the connection must end, or null to refuse it. */
  async authorize(body: unknown): Promise<{ expireAt?: string } | null> {
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) return null;
    const { action, path, protocol, user, password } = parsed.data;
    if (action === 'api') {
      return this.secrets.isInternalSecret(password) ? {} : null;
    }
    if (action !== 'read' && action !== 'publish') return null;
    if (protocol !== 'webrtc' || !uuidSchema.safeParse(user).success)
      return null;
    // The signature covers the action, the path and the viewing, so a token
    // cannot serve for anything else than what it was issued for.
    if (!this.secrets.verifyToken({ action, path, subject: user }, password)) {
      return null;
    }
    const cameraId = action === 'read' ? await this.watchedCamera(user) : user;
    if (!cameraId || this.secrets.pathFor(cameraId) !== path) return null;
    if (!(await this.isOpen(cameraId, action))) return null;
    const expireAt = new Date(Date.now() + MAX_CONNECTION_MS[action]);
    return { expireAt: expireAt.toISOString() };
  }

  private async watchedCamera(accessId: string): Promise<string | undefined> {
    const access = await this.prisma.cameraAccess.findFirst({
      where: { id: accessId, endedAt: null },
      select: { cameraId: true },
    });
    return access?.cameraId;
  }

  private async isOpen(id: string, action: MediaAction): Promise<boolean> {
    const camera = await this.prisma.camera.findFirst({
      where: {
        id,
        enabled: true,
        noticePosted: true,
        archivedAt: null,
        ...(action === 'publish' ? { source: 'device' } : {}),
      },
      select: { id: true },
    });
    return camera !== null;
  }
}
