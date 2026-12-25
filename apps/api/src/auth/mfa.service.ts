import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MFA_INVALID, type MfaSetupDto } from '@nawba/shared';
import { compare } from 'bcryptjs';
import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from 'node:crypto';
import type { AuthUser } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { LoginAttemptsService } from './login-attempts.service';
import {
  hashRecoveryCode,
  matchTotp,
  newRecoveryCodes,
  newTotpSecret,
} from './totp';

const NONCE_LENGTH = 12;
const TAG_LENGTH = 16;
const ISSUER = 'Nawba';

interface MfaAccount {
  id: string;
  mfaSecret: string | null;
  mfaEnabledAt: Date | null;
  mfaLastStep: number;
  mfaRecoveryHashes: string[];
}

/** Second factor: codes from an authenticator app, plus recovery codes. */
@Injectable()
export class MfaService {
  private readonly key: Buffer;

  constructor(
    private readonly prisma: PrismaService,
    private readonly attempts: LoginAttemptsService,
    config: ConfigService,
  ) {
    const secret = config.getOrThrow<string>('JWT_SECRET');
    this.key = Buffer.from(hkdfSync('sha256', secret, '', 'nawba-mfa-v1', 32));
  }

  async setup(user: AuthUser, password: string): Promise<MfaSetupDto> {
    const account = await this.requirePassword(user.userId, password);
    await this.attempts.release(account.id);
    if (account.mfaEnabledAt) throw new ConflictException('Already enabled');
    const secret = newTotpSecret();
    const saved = await this.prisma.user.updateMany({
      where: { id: account.id, mfaEnabledAt: null },
      data: { mfaSecret: this.seal(account.id, secret), mfaLastStep: 0 },
    });
    if (saved.count !== 1) throw new ConflictException('Already enabled');
    const label = encodeURIComponent(`${ISSUER}:${account.email}`);
    return {
      secret,
      otpauthUrl: `otpauth://totp/${label}?secret=${secret}&issuer=${ISSUER}`,
    };
  }

  /** Turns the second factor on once the app has produced a valid code. */
  async enable(user: AuthUser, code: string): Promise<{ recoveryCodes: string[] }> {
    const account = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.userId },
    });
    if (account.mfaEnabledAt) throw new ConflictException('Already enabled');
    const step = account.mfaSecret
      ? matchTotp(this.open(account.id, account.mfaSecret), code, account.mfaLastStep)
      : undefined;
    if (step === undefined) throw new BadRequestException(MFA_INVALID);
    const recoveryCodes = newRecoveryCodes();
    await this.prisma.$transaction(async (tx) => {
      const enabled = await tx.user.updateMany({
        where: {
          id: account.id,
          mfaEnabledAt: null,
          mfaSecret: account.mfaSecret,
        },
        data: {
          mfaEnabledAt: new Date(),
          mfaLastStep: step,
          mfaRecoveryHashes: recoveryCodes.map(hashRecoveryCode),
        },
      });
      if (enabled.count !== 1) throw new ConflictException('Setup changed');
      // Devices that signed in with the password alone must sign in again.
      await tx.userSession.updateMany({
        where: { userId: account.id, revokedAt: null, NOT: { id: user.sessionId } },
        data: { revokedAt: new Date() },
      });
      await tx.auditLog.create({ data: this.audit(user, 'account.mfa_enabled') });
    });
    return { recoveryCodes };
  }

  async disable(user: AuthUser, password: string, code: string) {
    const account = await this.requirePassword(user.userId, password);
    if (!account.mfaEnabledAt || !(await this.consume(account, code))) {
      throw new BadRequestException(MFA_INVALID);
    }
    await this.attempts.release(account.id);
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: account.id },
        data: {
          mfaSecret: null,
          mfaEnabledAt: null,
          mfaLastStep: 0,
          mfaRecoveryHashes: [],
        },
      }),
      this.prisma.auditLog.create({
        data: this.audit(user, 'account.mfa_disabled'),
      }),
    ]);
    return { ok: true as const };
  }

  /** Accepts a code once. The conditional update decides between two requests. */
  async consume(account: MfaAccount, code: string): Promise<boolean> {
    if (/^\d{6}$/.test(code)) {
      if (!account.mfaSecret) return false;
      const secret = this.open(account.id, account.mfaSecret);
      const step = matchTotp(secret, code, account.mfaLastStep);
      if (step === undefined) return false;
      const used = await this.prisma.user.updateMany({
        where: { id: account.id, mfaLastStep: { lt: step } },
        data: { mfaLastStep: step },
      });
      return used.count === 1;
    }
    const digest = hashRecoveryCode(code);
    if (!account.mfaRecoveryHashes.includes(digest)) return false;
    const used = await this.prisma.$executeRaw`
      UPDATE users SET mfa_recovery_hashes = array_remove(mfa_recovery_hashes, ${digest})
      WHERE id = ${account.id}::uuid AND ${digest} = ANY(mfa_recovery_hashes)`;
    return used === 1;
  }

  private async requirePassword(userId: string, password: string) {
    const account = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    if (!(await this.attempts.reserve(userId))) {
      throw new BadRequestException('Too many attempts. Try again later.');
    }
    if (!(await compare(password, account.passwordHash))) {
      throw new BadRequestException('Current password is incorrect');
    }
    return account;
  }

  private audit(user: AuthUser, action: string) {
    return {
      organizationId: user.organizationId,
      branchId: user.branchId,
      actorUserId: user.userId,
      actorRole: user.roles[0],
      action,
      entityType: 'user',
      entityId: user.userId,
    };
  }

  /** The account id is authenticated, so a secret cannot move between rows. */
  private seal(accountId: string, secret: string): string {
    const nonce = randomBytes(NONCE_LENGTH);
    const cipher = createCipheriv('aes-256-gcm', this.key, nonce);
    cipher.setAAD(Buffer.from(accountId));
    const data = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
    return Buffer.concat([nonce, cipher.getAuthTag(), data]).toString('base64url');
  }

  private open(accountId: string, stored: string): string {
    try {
      const sealed = Buffer.from(stored, 'base64url');
      const tagEnd = NONCE_LENGTH + TAG_LENGTH;
      const decipher = createDecipheriv(
        'aes-256-gcm',
        this.key,
        sealed.subarray(0, NONCE_LENGTH),
        { authTagLength: TAG_LENGTH },
      );
      decipher.setAAD(Buffer.from(accountId));
      decipher.setAuthTag(sealed.subarray(NONCE_LENGTH, tagEnd));
      return Buffer.concat([
        decipher.update(sealed.subarray(tagEnd)),
        decipher.final(),
      ]).toString('utf8');
    } catch {
      throw new UnauthorizedException(MFA_INVALID);
    }
  }
}
