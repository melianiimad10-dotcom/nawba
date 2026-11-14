export const MANAGEABLE_ROLES = [
  'employee',
  'accountant',
  'hr_manager',
  'branch_manager',
  'company_admin',
  'super_admin',
] as const;

export type ManageableRole = (typeof MANAGEABLE_ROLES)[number];
