import { Injectable, NotFoundException } from '@nestjs/common';
import type { AccountSecurityDto } from '@nawba/shared';
import type { AuthUser } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';

/** Devices signed in to an account. Each person manages only their own. */
@Injectable()
export class SessionsService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(user: AuthUser): Promise<AccountSecurityDto> {
    const [account, sessions] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: user.userId },
        select: { mfaEnabledAt: true, mfaRecoveryHashes: true },
      }),
      this.prisma.userSession.findMany({
        where: {
          userId: user.userId,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        orderBy: { lastSeenAt: 'desc' },
        take: 50,
      }),
    ]);
    return {
      mfaEnabledAt: account.mfaEnabledAt?.toISOString() ?? null,
      recoveryCodesLeft: account.mfaRecoveryHashes.length,
      sessions: sessions.map((session) => ({
        id: session.id,
        device: session.device,
        createdAt: session.createdAt.toISOString(),
        lastSeenAt: session.lastSeenAt.toISOString(),
        current: session.id === user.sessionId,
      })),
    };
  }

  async revoke(user: AuthUser, id: string) {
    const { count } = await this.prisma.userSession.updateMany({
      where: { id, userId: user.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (count !== 1) throw new NotFoundException('Session not found');
    return { ok: true as const };
  }

  async revokeOthers(user: AuthUser) {
    const { count } = await this.prisma.userSession.updateMany({
      where: {
        userId: user.userId,
        revokedAt: null,
        NOT: { id: user.sessionId },
      },
      data: { revokedAt: new Date() },
    });
    return { revoked: count };
  }
}
