import { randomBytes } from 'node:crypto';
import { hashSync } from 'bcryptjs';
import type { LoginAttemptsService } from '../auth/login-attempts.service';
import type { AuthUser } from '../common/auth';
import type { LedgerSigner } from '../ledger/ledger.signer';
import type { PrismaService } from '../prisma/prisma.service';
import { MyDataService } from './my-data.service';

const PASSWORD = randomBytes(12).toString('hex');
const passwordHash = hashSync(PASSWORD, 4);
const user: AuthUser = {
  userId: 'user-1',
  organizationId: 'org-1',
  employeeId: 'employee-1',
  roles: ['employee'],
};

function setup({ free = true, employee = { id: 'employee-1' } as object | null } = {}) {
  const db = {
    employee: { findFirst: jest.fn().mockResolvedValue(employee) },
    user: { findUniqueOrThrow: jest.fn().mockResolvedValue({ passwordHash }) },
    $transaction: jest.fn().mockResolvedValue('copy'),
  };
  const attempts = {
    reserve: jest.fn().mockResolvedValue(free),
    release: jest.fn().mockResolvedValue(undefined),
  };
  const service = new MyDataService(
    db as unknown as PrismaService,
    attempts as unknown as LoginAttemptsService,
    {} as LedgerSigner,
  );
  const ask = (password: string, who = user) =>
    service.export(who, { password, locale: 'fr' });
  return { db, attempts, ask };
}

describe('MyDataService', () => {
  it('gives the attempt back after the right password', async () => {
    const { db, attempts, ask } = setup();
    await expect(ask(PASSWORD)).resolves.toBe('copy');
    expect(attempts.reserve).toHaveBeenCalledWith('user-1');
    expect(attempts.release).toHaveBeenCalledWith('user-1');
    expect(db.employee.findFirst.mock.calls[0][0].where).toEqual({
      id: 'employee-1',
      organizationId: 'org-1',
    });
  });

  it('keeps a wrong password counted and reads nothing', async () => {
    const { db, attempts, ask } = setup();
    await expect(ask(`${PASSWORD}x`)).rejects.toMatchObject({ status: 400 });
    expect(attempts.release).not.toHaveBeenCalled();
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('refuses even the right password when no attempt is left', async () => {
    const { db, ask } = setup({ free: false });
    await expect(ask(PASSWORD)).rejects.toMatchObject({ status: 429 });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('refuses an account without an employee record of its organization', async () => {
    const { attempts, ask } = setup({ employee: null });
    await expect(ask(PASSWORD)).rejects.toMatchObject({ status: 403 });
    const unlinked = { ...user, employeeId: undefined };
    await expect(ask(PASSWORD, unlinked)).rejects.toMatchObject({ status: 403 });
    expect(attempts.reserve).not.toHaveBeenCalled();
  });
});
