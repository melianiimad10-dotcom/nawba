import {
  CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { AuthUser } from '../common/auth/auth-user';

interface LoginBucket {
  count: number;
  resetAt: number;
}

interface RequestLike {
  ip?: string;
  socket?: { remoteAddress?: string };
  user?: AuthUser;
}

@Injectable()
export class LoginRateLimitGuard implements CanActivate {
  private readonly maxAttempts: number;
  private readonly windowMs: number;
  private readonly buckets = new Map<string, LoginBucket>();

  constructor(config: ConfigService) {
    this.maxAttempts = this.positiveInteger(
      config.get<string>('LOGIN_RATE_LIMIT_MAX'),
      10,
    );
    this.windowMs =
      this.positiveInteger(
        config.get<string>('LOGIN_RATE_LIMIT_WINDOW_SECONDS'),
        60,
      ) * 1000;
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<RequestLike>();
    // A signed-in person uses their own counter, and cannot block sign-in.
    const key = request.user
      ? `account:${request.user.userId}`
      : `address:${request.ip ?? request.socket?.remoteAddress ?? 'unknown'}`;
    const now = Date.now();

    this.pruneExpired(now);

    const bucket = this.buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      this.buckets.set(key, {
        count: 1,
        resetAt: now + this.windowMs,
      });
      return true;
    }

    if (bucket.count >= this.maxAttempts) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((bucket.resetAt - now) / 1000),
      );

      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: 'Too many login attempts. Try again later.',
          retryAfterSeconds,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    bucket.count += 1;
    return true;
  }

  private pruneExpired(now: number): void {
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) {
        this.buckets.delete(key);
      }
    }
  }

  private positiveInteger(
    value: string | undefined,
    fallback: number,
  ): number {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0
      ? Math.floor(parsed)
      : fallback;
  }
}
