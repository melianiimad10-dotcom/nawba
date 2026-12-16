import { UnauthorizedException } from '@nestjs/common';

/** Use the same public error for a disabled account and a removed one. */
export function assertActiveAccount<T extends { status: string }>(
  account: T | null,
): asserts account is T {
  if (!account || account.status !== 'active') {
    throw new UnauthorizedException('Invalid session');
  }
}
