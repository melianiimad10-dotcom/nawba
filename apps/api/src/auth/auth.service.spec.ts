import { randomBytes } from 'node:crypto';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { hash } from 'bcryptjs';
import type { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

// Ephemeral test input; never used for a deployed account.
const validPassword = randomBytes(24).toString('base64url');

// Ephemeral test input; never used for a deployed account.
const currentPassword = randomBytes(24).toString('base64url');

// Ephemeral test input; never used for a deployed account.
const newPassword = randomBytes(24).toString('base64url');

// Ephemeral test input; never used for a deployed account.
const passwordFixture3 = randomBytes(24).toString('base64url');

const ORG_ID = '00000000-0000-0000-0000-000000000001';

const findUnique = jest.fn();
const update = jest.fn();
const resetFindUnique = jest.fn();
const txUserUpdate = jest.fn();
const txTokenClaim = jest.fn();
const transaction = jest.fn();
const signAsync = jest.fn().mockResolvedValue('signed-token');

const prisma = {
  user: { findUnique, update },
  passwordResetToken: { findUnique: resetFindUnique },
  $transaction: transaction,
} as unknown as PrismaService;
const jwt = { signAsync } as unknown as JwtService;
const service = new AuthService(prisma, jwt);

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
    txUserUpdate.mockResolvedValue({});
    txTokenClaim.mockResolvedValue({ count: 1 });
    transaction.mockImplementation(
      async (callback: (tx: unknown) => Promise<unknown>) =>
        callback({
          $queryRaw: jest.fn().mockResolvedValue([]),
          user: { update: txUserUpdate },
          passwordResetToken: { updateMany: txTokenClaim },
        }),
    );
  });

  it('returns a token and roles for valid credentials', async () => {
    const passwordHash = await hash(validPassword, 4);
    findUnique.mockResolvedValue(userRecord({ passwordHash }));

    const result = await service.login({
      email: 'Admin@Example.com',
      password: validPassword,
    });

    expect(result.accessToken).toBe('signed-token');
    expect(result.user.roles).toEqual(['super_admin']);
    expect(signAsync).toHaveBeenCalledWith(
      expect.objectContaining({ tokenVersion: 0 }),
    );
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          failedLoginAttempts: 0,
          lockedUntil: null,
          lastLoginAt: expect.any(Date),
        }),
      }),
    );
  });

  it('ignores role assignments from another organization', async () => {
    const passwordHash = await hash(validPassword, 4);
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
        password: validPassword,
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

  it('rejects an invalid password and records the attempt', async () => {
    const passwordHash = await hash(validPassword, 4);
    findUnique.mockResolvedValue(userRecord({ passwordHash }));

    await expect(
      service.login({
        email: 'admin@example.com',
        password: 'wrong-password',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ failedLoginAttempts: 1 }),
      }),
    );
  });

  it('locks an account after five failed attempts', async () => {
    const passwordHash = await hash(validPassword, 4);
    findUnique.mockResolvedValue(
      userRecord({ passwordHash, failedLoginAttempts: 4 }),
    );

    await expect(
      service.login({
        email: 'admin@example.com',
        password: 'wrong-password',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          failedLoginAttempts: 5,
          lockedUntil: expect.any(Date),
        }),
      }),
    );
  });

  it('rejects a locked account without comparing the password', async () => {
    findUnique.mockResolvedValue(
      userRecord({
        lockedUntil: new Date(Date.now() + 60_000),
      }),
    );

    await expect(
      service.login({
        email: 'admin@example.com',
        password: validPassword,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(update).not.toHaveBeenCalled();
  });

  it('increments tokenVersion on logout', async () => {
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
    const passwordHash = await hash(currentPassword, 4);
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
          currentPassword: currentPassword,
          newPassword: newPassword,
        },
      ),
    ).resolves.toEqual({ ok: true });

    expect(update).toHaveBeenCalledWith(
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
        newPassword: newPassword,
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
      id: 'token-1',
      userId: 'user-1',
      usedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      user: { status: 'active' },
    });
    txTokenClaim.mockResolvedValue({ count: 0 });
    await expect(
      service.confirmPasswordReset({
        token: 'a'.repeat(32),
        newPassword: newPassword,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(txUserUpdate).not.toHaveBeenCalled();
  });

  it(passwordFixture3, async () => {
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
        newPassword: newPassword,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
