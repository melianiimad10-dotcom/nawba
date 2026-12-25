import type { Prisma } from '@prisma/client';
import { auditActor } from '../audit/audit.service';
import type { AuthUser } from '../common/auth/auth-user';

/**
 * Whoever controls an account can act in its owner's name, so every change to
 * one is written in the same transaction. Never a password or a token.
 */
export async function recordAccountChange(
  tx: Prisma.TransactionClient,
  actor: AuthUser,
  change: {
    organizationId: string;
    targetId: string;
    action: string;
    after?: Prisma.InputJsonObject;
  },
): Promise<void> {
  await tx.auditLog.create({
    data: {
      organizationId: change.organizationId,
      ...auditActor(actor),
      action: change.action,
      entityType: 'user',
      entityId: change.targetId,
      after: change.after,
    },
  });
}
