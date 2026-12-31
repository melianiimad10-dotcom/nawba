import type { RoleName } from '@nawba/shared';

const ADMINS: RoleName[] = ['super_admin', 'company_admin'];
const MANAGERS: RoleName[] = [...ADMINS, 'hr_manager', 'branch_manager'];
const EVERYONE: RoleName[] = [...MANAGERS, 'accountant', 'employee'];

export const FEATURE_GROUPS = [
  'attendance',
  'planning',
  'requests',
  'pay',
  'people',
  'trust',
  'cameras',
  'servers',
] as const;
export type FeatureGroup = (typeof FEATURE_GROUPS)[number];

/** Where each feature lives and who may use it. Its words are in texts.*.ts. */
export const FEATURES = [
  { id: 'start', group: 'attendance', href: '/start', roles: ADMINS },
  { id: 'rollCall', group: 'attendance', href: '/roll-call', roles: MANAGERS },
  { id: 'wall', group: 'attendance', href: '/wall', roles: MANAGERS },
  { id: 'scan', group: 'attendance', href: '/scan', roles: EVERYONE },
  { id: 'qr', group: 'attendance', href: '/qr', roles: MANAGERS },
  { id: 'offline', group: 'attendance', href: '/me', roles: EVERYONE },
  { id: 'manual', group: 'attendance', href: '/attendance', roles: MANAGERS },
  { id: 'dashboard', group: 'attendance', href: '/dashboard', roles: [...MANAGERS, 'accountant'] },
  { id: 'notifications', group: 'attendance', href: '/notifications', roles: EVERYONE },
  { id: 'control', group: 'attendance', href: '/control', roles: MANAGERS },
  { id: 'reports', group: 'attendance', href: '/reports', roles: [...MANAGERS, 'accountant'] },
  { id: 'replay', group: 'attendance', href: '/control', roles: MANAGERS },
  { id: 'shifts', group: 'planning', href: '/shifts', roles: MANAGERS },
  { id: 'fairness', group: 'planning', href: '/fairness', roles: EVERYONE },
  { id: 'swaps', group: 'planning', href: '/swaps', roles: EVERYONE },
  { id: 'staffing', group: 'planning', href: '/staffing', roles: MANAGERS },
  { id: 'holidays', group: 'planning', href: '/holidays', roles: EVERYONE },
  { id: 'leave', group: 'requests', href: '/me', roles: EVERYONE },
  { id: 'overtime', group: 'requests', href: '/me', roles: EVERYONE },
  { id: 'corrections', group: 'requests', href: '/me', roles: EVERYONE },
  { id: 'decisions', group: 'requests', href: '/requests', roles: MANAGERS },
  { id: 'payroll', group: 'pay', href: '/payroll', roles: [...ADMINS, 'accountant'] },
  { id: 'payslip', group: 'pay', href: '/payroll', roles: EVERYONE },
  { id: 'simulator', group: 'pay', href: '/payroll', roles: [...ADMINS, 'accountant'] },
  { id: 'employees', group: 'people', href: '/employees', roles: MANAGERS },
  { id: 'branches', group: 'people', href: '/branches', roles: MANAGERS },
  { id: 'hr', group: 'people', href: '/hr', roles: [...ADMINS, 'hr_manager'] },
  { id: 'users', group: 'people', href: '/users', roles: ADMINS },
  { id: 'proofs', group: 'trust', href: '/ledger', roles: EVERYONE },
  { id: 'chain', group: 'trust', href: '/ledger', roles: [...ADMINS, 'hr_manager', 'accountant'] },
  { id: 'audit', group: 'trust', href: '/audit', roles: ADMINS },
  { id: 'witness', group: 'trust', href: '/witness', roles: EVERYONE },
  { id: 'alerts', group: 'trust', href: '/alerts', roles: EVERYONE },
  { id: 'fileViews', group: 'trust', href: '/file-views', roles: EVERYONE },
  { id: 'myData', group: 'trust', href: '/my-data', roles: EVERYONE },
  { id: 'security', group: 'trust', href: '/security', roles: EVERYONE },
  { id: 'cameraWall', group: 'cameras', href: '/cameras', roles: [...ADMINS, 'branch_manager'] },
  { id: 'cameraSetup', group: 'cameras', href: '/cameras/manage', roles: ADMINS },
  { id: 'cameraRegister', group: 'cameras', href: '/cameras/register', roles: EVERYONE },
  { id: 'system', group: 'servers', href: '/system', roles: ['super_admin'] },
  { id: 'backup', group: 'servers', href: '/system', roles: ['super_admin'] },
  { id: 'box', group: 'servers', href: null, roles: ['super_admin'] },
] as const satisfies readonly {
  id: string;
  group: FeatureGroup;
  href: string | null;
  roles: readonly RoleName[];
}[];

export type FeatureId = (typeof FEATURES)[number]['id'];

export interface FeatureText {
  name: string;
  /** What it does, in one or two sentences. */
  what: string;
  /** How to use it, in order. */
  how: string[];
  /** What it does not do. */
  limit?: string;
}
export type GuideTexts = Record<FeatureId, FeatureText>;
