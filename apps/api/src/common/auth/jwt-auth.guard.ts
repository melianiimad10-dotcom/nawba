import { assertActiveAccount } from './active-account';
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { resolveAccessScope } from './access';
import type { AuthUser, JwtPayload } from './auth-user';

const SESSION_TOUCH_MS = 60_000;

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context
      .switchToHttp()
      .getRequest<{ headers: { authorization?: string }; user?: AuthUser }>();
    const header = request.headers.authorization;

    if (!header?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing bearer token');
    }

    const token = header.slice('Bearer '.length);
    let payload: JwtPayload;

    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }

    // Re-check the live account so deactivation, role changes, branch
    // transfers, employee relinking, and logout revocation take effect
    // before token expiry.
    const dbUser = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: { userRoles: { include: { role: true } } },
    });

    assertActiveAccount(dbUser);

    if (
      (payload.tokenVersion ?? 0) !== (dbUser.tokenVersion ?? 0)
    ) {
      throw new UnauthorizedException('Invalid session');
    }

    if (payload.sid) await this.touchSession(payload.sid, dbUser.id);

    const roles = dbUser.userRoles
      .filter(
        (userRole) => userRole.organizationId === dbUser.organizationId,
      )
      .filter((userRole) => {
        const roleOrganizationId = userRole.role.organizationId;
        return (
          roleOrganizationId === null ||
          roleOrganizationId === dbUser.organizationId
        );
      })
      .map((userRole) => userRole.role.name);

    if (roles.length === 0) {
      throw new ForbiddenException('No role assigned');
    }

    request.user = {
      userId: dbUser.id,
      organizationId: dbUser.organizationId,
      branchId: dbUser.branchId ?? undefined,
      employeeId: dbUser.employeeId ?? undefined,
      roles,
      ...(payload.sid ? { sessionId: payload.sid } : {}),
    };

    // Deny unknown roles instead of guessing a scope for them.
    resolveAccessScope(request.user);

    return true;
  }

  /** Refuses a revoked device, and notes its activity at most once a minute. */
  private async touchSession(id: string, userId: string): Promise<void> {
    const session = await this.prisma.userSession.findUnique({ where: { id } });
    if (!session || session.userId !== userId || session.revokedAt) {
      throw new UnauthorizedException('Invalid session');
    }
    if (Date.now() - session.lastSeenAt.getTime() > SESSION_TOUCH_MS) {
      await this.prisma.userSession.updateMany({
        where: { id },
        data: { lastSeenAt: new Date() },
      });
    }
  }
}
