import { ForbiddenException } from '@nestjs/common';
import type { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../common/auth/auth-user';
import type { FileViewRecorder } from '../file-views/file-view-recorder.service';
import type { PrismaService } from '../prisma/prisma.service';
import { EmployeesService } from './employees.service';

const manager: AuthUser = {
  userId: 'user-2',
  organizationId: 'org-1',
  branchId: 'branch-1',
  roles: ['branch_manager'],
};
const employee = {
  id: 'emp-1',
  organizationId: 'org-1',
  branchId: 'branch-1',
  departmentId: null,
  status: 'active',
};
const opened = { organizationId: 'org-1', employeeId: 'emp-1', section: 'profile' };

function setup(found = employee) {
  const record = jest.fn().mockResolvedValue(undefined);
  const recordWithin = jest.fn().mockResolvedValue(undefined);
  const update = jest.fn().mockResolvedValue(employee);
  const db = {
    employee: { findUnique: jest.fn().mockResolvedValue(found), update },
    branch: {
      findUnique: jest.fn().mockResolvedValue({ id: 'branch-1', organizationId: 'org-1' }),
    },
    auditLog: { create: jest.fn() },
    $queryRaw: jest.fn(),
    $transaction: (work: (tx: unknown) => unknown) => work(db),
  };
  const service = new EmployeesService(
    db as unknown as PrismaService,
    { record: jest.fn() } as unknown as AuditService,
    { record, recordWithin } as unknown as FileViewRecorder,
  );
  return { service, record, recordWithin, update };
}

describe('EmployeesService file openings', () => {
  it('records a profile and the answers that contain one', async () => {
    const { service, record, recordWithin } = setup();
    await service.findOne('emp-1', manager);
    await service.update('emp-1', {}, manager);
    await service.transfer('emp-1', { branchId: 'branch-1' }, manager);
    await service.setStatus('emp-1', { status: 'active' }, manager);
    expect(record.mock.calls).toEqual(Array(3).fill([opened, manager]));
    expect(recordWithin).toHaveBeenCalledWith(expect.anything(), opened, manager);
  });

  it('returns and changes nothing when the opening cannot be recorded', async () => {
    const { service, record, recordWithin, update } = setup();
    const down = new Error('register down');
    record.mockRejectedValue(down);
    recordWithin.mockRejectedValue(down);
    await expect(service.findOne('emp-1', manager)).rejects.toThrow(down);
    await expect(service.update('emp-1', {}, manager)).rejects.toThrow(down);
    await expect(
      service.transfer('emp-1', { branchId: 'branch-1' }, manager),
    ).rejects.toThrow(down);
    await expect(
      service.setStatus('emp-1', { status: 'active' }, manager),
    ).rejects.toThrow(down);
    expect(update).not.toHaveBeenCalled();
  });

  it('records nothing for a refused reader', async () => {
    const { service, record } = setup({ ...employee, branchId: 'branch-2' });
    await expect(service.findOne('emp-1', manager)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(record).not.toHaveBeenCalled();
  });
});
