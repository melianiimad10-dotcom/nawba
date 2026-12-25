import { apiPath, chooseRegister, pageLink } from './model';

const id = '3f0b2a52-6a57-4d2f-9a5e-0d6d3e5a7c11';

describe('file views model', () => {
  it('opens an inquiry for administrators only', () => {
    expect(chooseRegister({}, true, id)).toEqual({ kind: 'inquiry', employeeId: id });
    expect(chooseRegister({ employeeId: id }, false, id)).toEqual({ kind: 'mine' });
    expect(chooseRegister({ employeeId: id }, true, '../users')).toEqual({ kind: 'mine' });
    expect(chooseRegister({}, true, undefined)).toBeNull();
  });

  it('keeps the employee when the page changes', () => {
    const inquiry = { kind: 'inquiry', employeeId: id } as const;
    expect(apiPath(inquiry, 2)).toBe(`/api/file-views/employees/${id}?page=2`);
    expect(pageLink(inquiry, 2)).toBe(`/file-views?employee=${id}&page=2`);
    expect(apiPath({ kind: 'mine' }, 1)).toBe('/api/file-views/mine?page=1');
    expect(pageLink({ kind: 'mine' }, 3)).toBe('/file-views?page=3');
  });
});
