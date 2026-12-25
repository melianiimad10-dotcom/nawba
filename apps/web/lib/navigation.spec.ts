import type { AuthenticatedUser } from '@nawba/shared';
import { getMessages } from './i18n/messages';
import { buildNavItems, everydayItems } from './navigation';

const user = (roles: string[], more: Partial<AuthenticatedUser> = {}) =>
  ({ roles, organizationKind: 'company', ...more }) as AuthenticatedUser;
const linked = { employeeId: 'e' };
const menu = (who: AuthenticatedUser, settingUp = false) =>
  everydayItems(who, buildNavItems(who, getMessages('fr').nav, 'fr'), settingUp).map(
    ({ href }) => href,
  );

describe('everydayItems', () => {
  it.each([
    [['employee'], linked, ['/me', '/scan', '/payroll', '/ledger', '/guide']],
    [['accountant'], {}, ['/dashboard', '/payroll', '/reports', '/guide']],
    [['branch_manager'], linked, ['/me', '/dashboard', '/roll-call', '/requests', '/shifts', '/employees', '/guide']],
    [['hr_manager'], {}, ['/dashboard', '/roll-call', '/requests', '/employees', '/hr', '/guide']],
    [['company_admin'], {}, ['/dashboard', '/roll-call', '/requests', '/employees', '/payroll', '/guide']],
    // The widest role decides.
    [['employee', 'super_admin'], linked, ['/me', '/dashboard', '/roll-call', '/requests', '/employees', '/payroll', '/guide']],
  ])('gives %j a short menu', (roles, more, expected) => {
    expect(menu(user(roles, more))).toEqual(expected);
    expect(expected.length).toBeLessThanOrEqual(7);
  });

  it('leaves out what a school does not use', () => {
    expect(menu(user(['company_admin'], { organizationKind: 'school' }))).not.toContain('/payroll');
  });

  it('puts the first steps on top until they are done', () => {
    expect(menu(user(['company_admin']), true)[0]).toBe('/start');
    expect(menu(user(['company_admin']))).not.toContain('/start');
    // Only an administrator has these steps.
    expect(menu(user(['branch_manager']), true)).not.toContain('/start');
  });

  it('names people and places in the language of the reader', () => {
    const items = buildNavItems(
      user(['company_admin'], { organizationKind: 'school' }),
      getMessages('ar').nav,
      'ar',
    );
    expect(items.find(({ href }) => href === '/employees')?.label).toBe('التلاميذ');
  });
});
