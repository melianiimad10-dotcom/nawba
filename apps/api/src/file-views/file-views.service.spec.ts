import { NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../common/auth';
import type { PrismaService } from '../prisma/prisma.service';
import { FileViewsService } from './file-views.service';

const user: AuthUser = {
  userId: 'user-1',
  organizationId: 'org-1',
  employeeId: 'employee-1',
  roles: ['employee'],
};
const row = {
  id: 'view-1',
  section: 'hr',
  viewerRole: 'hr_manager',
  openedAt: new Date('2026-12-24T09:00:00Z'),
  user: { fullName: 'Amel' },
};

function setup() {
  const db = {
    employee: {
      findFirst: jest.fn().mockResolvedValue({ fullName: 'Test', employeeNumber: 'T-1' }),
    },
    employeeFileView: {
      findMany: jest.fn().mockResolvedValue([row]),
      count: jest.fn().mockResolvedValue(21),
    },
  };
  return { db, service: new FileViewsService(db as unknown as PrismaService) };
}

describe('FileViewsService', () => {
  it('shows the employee the role, never the name', async () => {
    const { db, service } = setup();
    const page = await service.mine(user, 2);
    expect(page).toMatchObject({ total: 21, page: 2, pageSize: 20 });
    expect(page.items[0]).toEqual({
      id: 'view-1',
      section: 'hr',
      viewerRole: 'hr_manager',
      viewerName: null,
      openedAt: '2026-12-24T09:00:00.000Z',
    });
    expect(db.employeeFileView.findMany.mock.calls[0][0]).toMatchObject({
      where: { organizationId: 'org-1', employeeId: 'employee-1' },
      skip: 20,
    });
  });

  it('reads nothing for an account without an employee file', async () => {
    const { db, service } = setup();
    const page = await service.mine({ ...user, employeeId: undefined }, 1);
    expect(page.total).toBe(0);
    expect(db.employeeFileView.findMany).not.toHaveBeenCalled();
  });

  it('names the viewers for an administrator of the organization only', async () => {
    const { db, service } = setup();
    const page = await service.ofEmployee('employee-1', user, 1);
    expect(page.items[0].viewerName).toBe('Amel');
    expect(page.employee.fullName).toBe('Test');
    db.employee.findFirst.mockResolvedValue(null);
    await expect(service.ofEmployee('employee-1', user, 1)).rejects.toThrow(
      NotFoundException,
    );
  });
});
