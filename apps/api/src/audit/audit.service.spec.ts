import type { AuthUser } from '../common/auth/auth-user';
import type { PrismaService } from '../prisma/prisma.service';
import { AuditService } from './audit.service';

const ORG_ID = 'org-1';

const hrUser: AuthUser = {
  userId: 'user-hr',
  organizationId: ORG_ID,
  roles: ['hr_manager'],
};

const superAdmin: AuthUser = {
  userId: 'user-root',
  organizationId: 'org-root',
  roles: ['super_admin'],
};

describe('AuditService', () => {
  const auditCreate = jest.fn();
  const auditFindMany = jest.fn();
  const auditCount = jest.fn();

  const prisma = {
    auditLog: {
      create: auditCreate,
      findMany: auditFindMany,
      count: auditCount,
    },
  } as unknown as PrismaService;

  const service = new AuditService(prisma);

  beforeEach(() => {
    jest.clearAllMocks();
    auditCreate.mockResolvedValue({});
    auditFindMany.mockResolvedValue([]);
    auditCount.mockResolvedValue(0);
  });

  it('records the supplied audit payload', async () => {
    await service.record({
      organizationId: ORG_ID,
      branchId: 'branch-1',
      actorUserId: 'user-1',
      actorRole: 'branch_manager',
      action: 'leave.approved',
      entityType: 'leave_request',
      entityId: 'leave-1',
      reason: 'Approved',
      after: { status: 'approved' },
    });

    expect(auditCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId: ORG_ID,
        action: 'leave.approved',
        entityId: 'leave-1',
      }),
    });
  });

  it('swallows failures for best-effort audit writes', async () => {
    auditCreate.mockRejectedValue(new Error('audit unavailable'));

    await expect(
      service.recordSafe({
        organizationId: ORG_ID,
        action: 'employee.profile.updated',
        entityType: 'employee',
      }),
    ).resolves.toBeUndefined();
  });

  it('scopes non-global audit reads to the organization', async () => {
    await service.list({ page: 1, pageSize: 20 }, hrUser);

    expect(auditFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ organizationId: ORG_ID }),
      }),
    );
  });

  it('does not restrict global audit reads by organization', async () => {
    await service.list({ page: 1, pageSize: 20 }, superAdmin);

    const where = auditFindMany.mock.calls[0][0].where;
    expect(where.organizationId).toBeUndefined();
  });

  it('applies action, entity, and date filters', async () => {
    await service.list(
      {
        page: 2,
        pageSize: 10,
        action: 'leave.approved',
        entityType: 'leave_request',
        entityId: 'leave-1',
        from: '2026-11-01',
        to: '2026-11-08',
      },
      hrUser,
    );

    expect(auditFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: ORG_ID,
          action: 'leave.approved',
          entityType: 'leave_request',
          entityId: 'leave-1',
          createdAt: {
            gte: new Date('2026-11-01T00:00:00.000Z'),
            lte: new Date('2026-11-08T23:59:59.999Z'),
          },
        }),
        skip: 10,
        take: 10,
      }),
    );
  });

  it('maps audit rows to DTOs', async () => {
    auditFindMany.mockResolvedValue([
      {
        id: 'audit-1',
        organizationId: ORG_ID,
        branchId: 'branch-1',
        actorUserId: 'user-1',
        actorRole: 'branch_manager',
        action: 'attendance.correction.approved',
        entityType: 'attendance_adjustment',
        entityId: 'adj-1',
        reason: 'Forgot card',
        before: null,
        after: { status: 'approved' },
        metadata: null,
        createdAt: new Date('2026-11-08T10:00:00.000Z'),
      },
    ]);
    auditCount.mockResolvedValue(1);

    const result = await service.list({ page: 1, pageSize: 20 }, hrUser);

    expect(result.items).toEqual([
      {
        id: 'audit-1',
        organizationId: ORG_ID,
        branchId: 'branch-1',
        actorUserId: 'user-1',
        actorRole: 'branch_manager',
        action: 'attendance.correction.approved',
        entityType: 'attendance_adjustment',
        entityId: 'adj-1',
        reason: 'Forgot card',
        before: null,
        after: { status: 'approved' },
        metadata: null,
        createdAt: '2026-11-08T10:00:00.000Z',
      },
    ]);
    expect(result.total).toBe(1);
  });
});
