import { NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../common/auth/auth-user';
import type { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from './notifications.service';

const ORG_ID = 'org-1';
const employeeUser: AuthUser = {
  userId: 'user-1',
  organizationId: ORG_ID,
  branchId: 'branch-1',
  employeeId: 'emp-1',
  roles: ['employee'],
};

describe('NotificationsService', () => {
  const userFindMany = jest.fn();
  const notificationCreate = jest.fn();
  const notificationCreateMany = jest.fn();
  const notificationFindMany = jest.fn();
  const notificationFindFirst = jest.fn();
  const notificationCount = jest.fn();
  const notificationUpdate = jest.fn();
  const notificationUpdateMany = jest.fn();

  const prisma = {
    user: { findMany: userFindMany },
    notification: {
      create: notificationCreate,
      createMany: notificationCreateMany,
      findMany: notificationFindMany,
      findFirst: notificationFindFirst,
      count: notificationCount,
      update: notificationUpdate,
      updateMany: notificationUpdateMany,
    },
  } as unknown as PrismaService;

  const service = new NotificationsService(prisma);

  beforeEach(() => {
    jest.clearAllMocks();
    notificationCreate.mockResolvedValue({});
    notificationCreateMany.mockResolvedValue({ count: 0 });
    notificationFindMany.mockResolvedValue([]);
    notificationCount.mockResolvedValue(0);
    notificationFindFirst.mockResolvedValue(null);
    notificationUpdate.mockResolvedValue({});
    notificationUpdateMany.mockResolvedValue({ count: 0 });
  });

  it('does not write notifications when no matching role users exist', async () => {
    userFindMany.mockResolvedValue([]);

    await service.createForRoles({
      organizationId: ORG_ID,
      branchId: 'branch-1',
      roleNames: ['branch_manager'],
      kind: 'leave.requested',
    });

    expect(notificationCreateMany).not.toHaveBeenCalled();
  });

  it('creates one notification per matching active user', async () => {
    userFindMany.mockResolvedValue([{ id: 'user-2' }, { id: 'user-3' }]);

    await service.createForRoles({
      organizationId: ORG_ID,
      branchId: 'branch-1',
      roleNames: ['branch_manager', 'hr_manager'],
      kind: 'leave.requested',
      data: { leaveRequestId: 'leave-1' },
    });

    expect(notificationCreateMany).toHaveBeenCalledWith({
      data: [
        {
          organizationId: ORG_ID,
          userId: 'user-2',
          kind: 'leave.requested',
          data: { leaveRequestId: 'leave-1' },
        },
        {
          organizationId: ORG_ID,
          userId: 'user-3',
          kind: 'leave.requested',
          data: { leaveRequestId: 'leave-1' },
        },
      ],
    });
  });

  it('lists own notifications with unread filtering and pagination', async () => {
    notificationFindMany.mockResolvedValue([
      {
        id: 'note-1',
        kind: 'leave.approved',
        data: { leaveRequestId: 'leave-1' },
        readAt: null,
        createdAt: new Date('2026-11-08T10:00:00.000Z'),
      },
    ]);
    notificationCount.mockResolvedValue(1);

    const result = await service.list(employeeUser, {
      page: 2,
      pageSize: 10,
      unreadOnly: true,
    });

    expect(notificationFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'user-1', readAt: null },
        skip: 10,
        take: 10,
      }),
    );
    expect(result).toEqual({
      items: [
        {
          id: 'note-1',
          kind: 'leave.approved',
          data: { leaveRequestId: 'leave-1' },
          readAt: null,
          createdAt: '2026-11-08T10:00:00.000Z',
        },
      ],
      total: 1,
      page: 2,
      pageSize: 10,
    });
  });

  it('returns 404 when marking a notification that is not the user own', async () => {
    notificationFindFirst.mockResolvedValue(null);

    await expect(
      service.markRead(employeeUser, 'note-coworker'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('marks a notification read only after verifying ownership', async () => {
    notificationFindFirst.mockResolvedValue({ id: 'note-1' });

    await service.markRead(employeeUser, 'note-1');

    expect(notificationFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'note-1', userId: 'user-1' },
      }),
    );
    expect(notificationUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'note-1' },
        data: { readAt: expect.any(Date) },
      }),
    );
  });

  it('marks only the user own unread notifications as read', async () => {
    await service.markAllRead(employeeUser);

    expect(notificationUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'user-1', readAt: null },
        data: { readAt: expect.any(Date) },
      }),
    );
  });

  it('counts only the user own unread notifications', async () => {
    notificationCount.mockResolvedValue(4);

    await expect(service.unreadCount(employeeUser)).resolves.toBe(4);
    expect(notificationCount).toHaveBeenCalledWith({
      where: { userId: 'user-1', readAt: null },
    });
  });
});
