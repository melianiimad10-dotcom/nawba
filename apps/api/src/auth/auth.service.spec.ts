import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { hash } from 'bcryptjs';
import type { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';
import type { LoginAttemptsService } from './login-attempts.service';
import type { MfaService } from './mfa.service';

const ORG_ID = '00000000-0000-0000-0000-000000000001';

const CORRECT_PASSWORD = randomUUID();
const WRONG_PASSWORD = randomUUID();
const NEW_PASSWORD = randomUUID();

const findUnique = jest.fn();
const update = jest.fn();
const resetFindUnique = jest.fn();
const txUserUpdate = jest.fn();
const txTokenClaim = jest.fn();
const transaction = jest.fn();
const signAsync = jest.fn().mockResolvedValue('signed-token');
const decode = jest.fn(() => ({ exp: 2_000_000_000 }));
const consume = jest.fn();
const attempts = { reserve: jest.fn(), release: jest.fn(), succeed: jest.fn() };
const txUserUpdateMany = jest.fn();
const txAudit = jest.fn();
const userSession = {
  create: jest.fn(),
  deleteMany: jest.fn(),
  updateMany: jest.fn(),
};

const prisma = {
  user: { findUnique, update },
  passwordResetToken: { findUnique: resetFindUnique },
  userSession,
  $transaction: transaction,
} as unknown as PrismaService;
const jwt = { signAsync, decode } as unknown as JwtService;
const service = new AuthService(prisma, jwt, {
  consume,
} as unknown as MfaService, attempts as unknown as LoginAttemptsService);

function userRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: 'user-1',
    email: 'admin@example.com',
    passwordHash: '',
    fullName: 'Admin',
    status: 'active',
    organizationId: ORG_ID,
    branchId: null,
    employeeId: null,
    tokenVersion: 0,
    failedLoginAttempts: 0,
    lockedUntil: null,
    userRoles: [
      {
        organizationId: ORG_ID,
        role: { name: 'super_admin', organizationId: ORG_ID },
      },
    ],
    ...overrides,
  };
}

describe('AuthService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    signAsync.mockResolvedValue('signed-token');
    update.mockResolvedValue({});
    attempts.reserve.mockResolvedValue(true);
    txUserUpdateMany.mockResolvedValue({ count: 1 });
    txUserUpdate.mockResolvedValue({});
    txTokenClaim.mockResolvedValue({ count: 1 });
    transaction.mockImplementation(
      async (work: unknown[] | ((tx: unknown) => Promise<unknown>)) =>
        Array.isArray(work) ? work : work({
          userSession,
          $queryRaw: jest.fn().mockResolvedValue([]),
          user: { update: txUserUpdate, updateMany: txUserUpdateMany },
          auditLog: { create: txAudit },
          passwordResetToken: { updateMany: txTokenClaim },
        }),
    );
  });

  it('returns a token and roles for valid credentials', async () => {
    const passwordHash = await hash(CORRECT_PASSWORD, 4);
    findUnique.mockResolvedValue(userRecord({ passwordHash }));

    const result = await service.login({
      email: 'Admin@Example.com',
      password: CORRECT_PASSWORD,
    });

    expect(result.accessToken).toBe('signed-token');
    expect(result.user.roles).toEqual(['super_admin']);
    expect(signAsync).toHaveBeenCalledWith(
      expect.objectContaining({ tokenVersion: 0 }),
    );
    expect(attempts.succeed).toHaveBeenCalledWith('user-1');
  });

  it('ignores role assignments from another organization', async () => {
    const passwordHash = await hash(CORRECT_PASSWORD, 4);
    findUnique.mockResolvedValue(
      userRecord({
        passwordHash,
        userRoles: [
          {
            organizationId: 'other-org',
            role: { name: 'super_admin', organizationId: 'other-org' },
          },
        ],
      }),
    );

    await expect(
      service.login({
        email: 'admin@example.com',
        password: CORRECT_PASSWORD,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('returns the current user profile', async () => {
    findUnique.mockResolvedValue(
      userRecord({
        organization: { timezone: 'Africa/Algiers' },
      }),
    );

    const result = await service.me({
      userId: 'user-1',
      organizationId: ORG_ID,
      roles: ['super_admin'],
    });

    expect(result).toMatchObject({
      id: 'user-1',
      fullName: 'Admin',
      roles: ['super_admin'],
    });
  });

  it('keeps the attempt counted after a wrong password', async () => {
    const passwordHash = await hash(CORRECT_PASSWORD, 4);
    findUnique.mockResolvedValue(userRecord({ passwordHash }));
    await expect(
      service.login({ email: 'admin@example.com', password: WRONG_PASSWORD }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(attempts.reserve).toHaveBeenCalledWith('user-1');
    expect(attempts.release).not.toHaveBeenCalled();
    expect(attempts.succeed).not.toHaveBeenCalled();
  });

  it('refuses the right password when no attempt is left', async () => {
    const passwordHash = await hash(CORRECT_PASSWORD, 4);
    findUnique.mockResolvedValue(userRecord({ passwordHash }));
    attempts.reserve.mockResolvedValue(false);
    await expect(
      service.login({ email: 'admin@example.com', password: CORRECT_PASSWORD }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(signAsync).not.toHaveBeenCalled();
  });

  it.each([
    ['no code', undefined, 'mfa_required', 1],
    ['a wrong code', '000000', 'mfa_invalid', 0],
  ])('refuses %s when the second factor is on', async (_, code, message, released) => {
    const passwordHash = await hash(CORRECT_PASSWORD, 4);
    findUnique.mockResolvedValue(
      userRecord({ passwordHash, mfaEnabledAt: new Date() }),
    );
    consume.mockResolvedValue(false);
    await expect(
      service.login({ email: 'admin@example.com', password: CORRECT_PASSWORD, code }),
    ).rejects.toThrow(message);
    expect(attempts.release).toHaveBeenCalledTimes(released);
    expect(signAsync).not.toHaveBeenCalled();
  });

  it('signs out only the current device', async () => {
    await service.logout({
      userId: 'user-1',
      organizationId: ORG_ID,
      roles: ['super_admin'],
      sessionId: 'session-1',
    });
    expect(userSession.updateMany).toHaveBeenCalledWith({
      where: { id: 'session-1', userId: 'user-1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(update).not.toHaveBeenCalled();
  });

  it('increments tokenVersion on logout without a device session', async () => {
    await expect(
      service.logout({
        userId: 'user-1',
        organizationId: ORG_ID,
        roles: ['super_admin'],
      }),
    ).resolves.toEqual({ ok: true });

    expect(update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { tokenVersion: { increment: 1 } },
    });
  });

  it('changes the password and revokes existing sessions', async () => {
    const passwordHash = await hash(CORRECT_PASSWORD, 4);
    findUnique.mockResolvedValue({
      id: 'user-1',
      status: 'active',
      passwordHash,
    });

    await expect(
      service.changePassword(
        {
          userId: 'user-1',
          organizationId: ORG_ID,
          roles: ['super_admin'],
        },
        {
          currentPassword: CORRECT_PASSWORD,
          newPassword: NEW_PASSWORD,
        },
      ),
    ).resolves.toEqual({ ok: true });

    expect(txUserUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          tokenVersion: { increment: 1 },
          failedLoginAttempts: 0,
          lockedUntil: null,
        }),
      }),
    );
  });

  it('confirms a single-use password reset token', async () => {
    resetFindUnique.mockResolvedValue({
      id: 'token-1',
      userId: 'user-1',
      usedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      user: { id: 'user-1', status: 'active' },
    });

    await expect(
      service.confirmPasswordReset({
        token: 'a'.repeat(32),
        newPassword: NEW_PASSWORD,
      }),
    ).resolves.toEqual({ ok: true });

    expect(transaction).toHaveBeenCalled();
    expect(txUserUpdate).toHaveBeenCalled();
    expect(txTokenClaim).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'token-1',
          usedAt: null,
          expiresAt: { gt: expect.any(Date) },
          user: { status: 'active' },
        },
        data: expect.objectContaining({ usedAt: expect.any(Date) }),
      }),
    );
  });

  it('keeps the password when a token is invalidated during redemption', async () => {
    resetFindUnique.mockResolvedValue({
      id: 'token-1', userId: 'user-1', usedAt: null,
      expiresAt: new Date(Date.now() + 60_000), user: { status: 'active' },
    });
    txTokenClaim.mockResolvedValue({ count: 0 });
    await expect(service.confirmPasswordReset({
      token: 'a'.repeat(32), newPassword: NEW_PASSWORD,
    })).rejects.toBeInstanceOf(BadRequestException);
    expect(txUserUpdate).not.toHaveBeenCalled();
  });

  it('rejects an expired password reset token', async () => {
    resetFindUnique.mockResolvedValue({
      id: 'token-1',
      userId: 'user-1',
      usedAt: null,
      expiresAt: new Date(Date.now() - 60_000),
      user: { id: 'user-1', status: 'active' },
    });

    await expect(
      service.confirmPasswordReset({
        token: 'a'.repeat(32),
        newPassword: NEW_PASSWORD,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
