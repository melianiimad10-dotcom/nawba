import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

/**
 * Limits guesses per account. An attempt is counted before the slow password
 * check, so parallel requests cannot all read "not locked yet".
 */
@Injectable()
export class LoginAttemptsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Takes one of the remaining attempts, or answers false. */
  async reserve(userId: string, now = new Date()): Promise<boolean> {
    await this.prisma.user.updateMany({
      where: { id: userId, lockedUntil: { lte: now } },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });
    const { count } = await this.prisma.user.updateMany({
      where: {
        id: userId,
        lockedUntil: null,
        failedLoginAttempts: { lt: MAX_FAILED_ATTEMPTS },
      },
      data: { failedLoginAttempts: { increment: 1 } },
    });
    await this.prisma.user.updateMany({
      where: {
        id: userId,
        lockedUntil: null,
        failedLoginAttempts: { gte: MAX_FAILED_ATTEMPTS },
      },
      data: { lockedUntil: new Date(now.getTime() + LOCKOUT_MINUTES * 60_000) },
    });
    return count === 1;
  }

  /** Gives back an attempt that was not a wrong guess. */
  async release(userId: string): Promise<void> {
    await this.prisma.user.updateMany({
      where: { id: userId, failedLoginAttempts: { gt: 0 } },
      data: { failedLoginAttempts: { decrement: 1 }, lockedUntil: null },
    });
  }

  /** Clears the counter after a complete sign-in. */
  async succeed(userId: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
    });
  }
}
