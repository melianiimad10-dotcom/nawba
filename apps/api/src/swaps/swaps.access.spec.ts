import type { SwapProblem } from '@nawba/shared';
import type { AuthUser } from '../common/auth/auth-user';
import type { NotificationsService } from '../notifications/notifications.service';
import type { PrismaService } from '../prisma/prisma.service';
import { managedBranch, managesBranch, sideOf, visibleProblems } from './swaps.access';
import { SwapNotices } from './swaps.notices';

const user = (roles: string[], more: Partial<AuthUser> = {}): AuthUser => ({
  userId: 'user',
  organizationId: 'org',
  branchId: 'one',
  roles,
  ...more,
});

describe('swap access', () => {
  it('gives each role its branches', () => {
    expect(managedBranch(user(['employee']))).toBeNull();
    expect(managedBranch(user(['accountant']))).toBeNull();
    expect(managedBranch(user(['branch_manager']))).toBe('one');
    expect(managedBranch(user(['branch_manager'], { branchId: undefined }))).toBeNull();
    expect(managedBranch(user(['hr_manager']))).toBeUndefined();
  });

  it('does not let another role widen a branch manager', () => {
    const both = user(['branch_manager', 'accountant']);
    expect([managesBranch(both, 'one'), managesBranch(both, 'two')]).toEqual([true, false]);
  });

  it('finds the side of the caller', () => {
    const swap = { requesterId: 'a', colleagueId: 'b' };
    expect(
      ['a', 'b', 'c', undefined].map((employeeId) =>
        sideOf(user(['employee'], { employeeId }), swap),
      ),
    ).toEqual(['requester', 'colleague', null, null]);
  });

  it('hides why the other person cannot, except from a manager', () => {
    const problems: SwapProblem[] = [
      { kind: 'rest', side: 'requester', date: '2027-01-04' },
      { kind: 'leave', side: 'colleague', date: '2027-01-04' },
      { kind: 'days', side: 'colleague', date: '2027-01-05' },
    ];
    expect(visibleProblems(problems, 'requester', false)).toEqual([
      problems[0],
      { kind: 'other', side: 'colleague', date: null },
    ]);
    expect(visibleProblems(problems, null, true)).toEqual(problems);
  });
});

describe('swap notices', () => {
  it('does not turn a saved decision into a failure', async () => {
    const notices = new SwapNotices(
      { user: { findMany: jest.fn().mockResolvedValue([{ id: 'u' }]) } } as unknown as PrismaService,
      {
        createForUser: jest.fn().mockRejectedValue(new Error('down')),
      } as unknown as NotificationsService,
    );
    const warn = jest.spyOn(notices['logger'], 'warn').mockImplementation();
    const swap = { id: 's', organizationId: 'org', branchId: 'one' };
    await expect(notices.toEmployees(swap, ['e'], 'swap.approved')).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
  });
});
