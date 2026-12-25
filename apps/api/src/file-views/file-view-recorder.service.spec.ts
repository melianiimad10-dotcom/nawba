import type { AuthUser } from '../common/auth';
import type { PrismaService } from '../prisma/prisma.service';
import { FileViewRecorder, type OpenedFile } from './file-view-recorder.service';

const file: OpenedFile = {
  organizationId: 'org-1',
  employeeId: 'employee-1',
  section: 'payroll',
};
const viewer: AuthUser = {
  userId: 'user-1',
  organizationId: 'org-1',
  employeeId: 'employee-2',
  roles: ['hr_manager', 'accountant'],
};

function setup(recent: { id: string } | null = null) {
  const tx = {
    $executeRaw: jest.fn(),
    employeeFileView: {
      findFirst: jest.fn().mockResolvedValue(recent),
      create: jest.fn().mockResolvedValue({}),
    },
  };
  const $transaction = jest.fn((work: (client: typeof tx) => unknown) => work(tx));
  const db = { ...tx, $transaction };
  const recorder = new FileViewRecorder(db as unknown as PrismaService);
  return { db, recorder };
}

describe('FileViewRecorder', () => {
  it('stores the role that opens the section', async () => {
    const { db, recorder } = setup();
    await recorder.record(file, viewer);
    expect(db.employeeFileView.create).toHaveBeenCalledWith({
      data: {
        ...file,
        userId: 'user-1',
        viewerRole: 'accountant',
        openedAt: expect.any(Date),
      },
    });
  });

  it('ignores the opening of one’s own file', async () => {
    const { db, recorder } = setup();
    await recorder.record(file, { ...viewer, employeeId: file.employeeId });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('adds no line within fifteen minutes', async () => {
    const { db, recorder } = setup({ id: 'view-1' });
    const before = Date.now();
    await recorder.record(file, viewer);
    expect(db.employeeFileView.create).not.toHaveBeenCalled();
    const { openedAt } = db.employeeFileView.findFirst.mock.calls[0][0].where;
    expect(Math.abs(before - openedAt.gt.getTime() - 900_000)).toBeLessThan(1000);
  });

  it('lets a write failure reach the caller', async () => {
    const { db, recorder } = setup();
    db.employeeFileView.create.mockRejectedValue(new Error('read-only'));
    await expect(recorder.record(file, viewer)).rejects.toThrow('read-only');
  });
});
