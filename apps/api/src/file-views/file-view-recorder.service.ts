import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { FILE_VIEW_WINDOW_MINUTES, type FileSection } from '@nawba/shared';
import type { AuthUser } from '../common/auth';
import { PrismaService } from '../prisma/prisma.service';

/** Roles that open each part, the one that explains the access first. */
const SECTION_ROLES: Record<FileSection, readonly string[]> = {
  profile: ['super_admin', 'company_admin', 'hr_manager', 'branch_manager'],
  hr: ['super_admin', 'company_admin', 'hr_manager'],
  payroll: ['super_admin', 'company_admin', 'accountant'],
};

/** What was opened: the employee, their organization and the part. */
export interface OpenedFile {
  organizationId: string;
  employeeId: string;
  section: FileSection;
}

function viewerRole({ roles }: AuthUser, section: FileSection): string {
  return (
    SECTION_ROLES[section].find((role) => roles.includes(role)) ?? roles[0] ?? ''
  );
}

/**
 * Writes the register of opened files. Call it once access is granted and
 * before the data is returned: an error here must reach the caller, so that
 * nothing is read without a line.
 */
@Injectable()
export class FileViewRecorder {
  constructor(private readonly prisma: PrismaService) {}

  /** Records an opening. Parallel requests of one person wait for each other. */
  async record(file: OpenedFile, user: AuthUser): Promise<void> {
    if (user.employeeId === file.employeeId) return;
    const key = `file-view:${user.userId}:${file.employeeId}:${file.section}`;
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
      await this.recordWithin(tx, file, user);
    });
  }

  /**
   * Records inside the caller's transaction. It takes no lock, because the
   * caller may already hold one on the employee and the two could block each
   * other: at worst, two simultaneous requests leave two lines.
   */
  async recordWithin(
    tx: Prisma.TransactionClient,
    file: OpenedFile,
    user: AuthUser,
  ): Promise<void> {
    if (user.employeeId === file.employeeId) return;
    const now = Date.now();
    const recent = await tx.employeeFileView.findFirst({
      where: {
        ...file,
        userId: user.userId,
        openedAt: { gt: new Date(now - FILE_VIEW_WINDOW_MINUTES * 60_000) },
      },
      select: { id: true },
    });
    if (recent) return;
    await tx.employeeFileView.create({
      data: {
        ...file,
        userId: user.userId,
        viewerRole: viewerRole(user, file.section),
        openedAt: new Date(now),
      },
    });
  }
}
