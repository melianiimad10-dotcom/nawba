import {
  HttpException,
  HttpStatus,
  type ExecutionContext,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { LoginRateLimitGuard } from './login-rate-limit.guard';

function configWith(
  max: string | undefined,
  windowSeconds: string | undefined,
): ConfigService {
  return {
    get: jest.fn((key: string) => {
      if (key === 'LOGIN_RATE_LIMIT_MAX') {
        return max;
      }
      if (key === 'LOGIN_RATE_LIMIT_WINDOW_SECONDS') {
        return windowSeconds;
      }
      return undefined;
    }),
  } as unknown as ConfigService;
}

function contextFor(ip: string): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ ip }),
    }),
  } as unknown as ExecutionContext;
}

describe('LoginRateLimitGuard', () => {
  let now = 1_000_000;
  let dateSpy: jest.SpyInstance<number, []>;

  beforeEach(() => {
    now = 1_000_000;
    dateSpy = jest
      .spyOn(Date, 'now')
      .mockImplementation(() => now);
  });

  afterEach(() => {
    dateSpy.mockRestore();
  });

  it('allows requests up to the configured limit', () => {
    const guard = new LoginRateLimitGuard(configWith('2', '60'));
    const context = contextFor('10.0.0.1');

    expect(guard.canActivate(context)).toBe(true);
    expect(guard.canActivate(context)).toBe(true);
  });

  it('rejects the request after the limit with 429 and retry metadata', () => {
    const guard = new LoginRateLimitGuard(configWith('2', '60'));
    const context = contextFor('10.0.0.1');

    guard.canActivate(context);
    guard.canActivate(context);

    try {
      guard.canActivate(context);
      throw new Error('Expected rate limit exception');
    } catch (error) {
      expect(error).toBeInstanceOf(HttpException);
      const exception = error as HttpException;
      expect(exception.getStatus()).toBe(
        HttpStatus.TOO_MANY_REQUESTS,
      );
      expect(exception.getResponse()).toMatchObject({
        retryAfterSeconds: 60,
      });
    }
  });

  it('tracks clients independently by IP', () => {
    const guard = new LoginRateLimitGuard(configWith('1', '60'));

    expect(guard.canActivate(contextFor('10.0.0.1'))).toBe(true);
    expect(guard.canActivate(contextFor('10.0.0.2'))).toBe(true);
    expect(() => guard.canActivate(contextFor('10.0.0.1'))).toThrow(
      HttpException,
    );
  });

  it('resets the bucket after the window expires', () => {
    const guard = new LoginRateLimitGuard(configWith('1', '60'));
    const context = contextFor('10.0.0.1');

    expect(guard.canActivate(context)).toBe(true);
    expect(() => guard.canActivate(context)).toThrow(HttpException);

    now += 60_001;

    expect(guard.canActivate(context)).toBe(true);
  });

  it('falls back to safe defaults for missing configuration', () => {
    const guard = new LoginRateLimitGuard(
      configWith(undefined, undefined),
    );
    const context = contextFor('10.0.0.1');

    for (let attempt = 0; attempt < 10; attempt += 1) {
      expect(guard.canActivate(context)).toBe(true);
    }

    expect(() => guard.canActivate(context)).toThrow(HttpException);
  });
});
