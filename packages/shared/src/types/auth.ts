import type { OrganizationKind } from '../schemas/roll-call';
export interface AccountIdentity {
  id: string;
  email: string;
  fullName: string;
  organizationId: string;
  branchId?: string;
  employeeId?: string;
  roles: string[];
}

/** The session endpoint additionally resolves the organization's time zone. */
export interface AuthenticatedUser extends AccountIdentity {
  timezone: string;
  /** Absent in answers of an older API: read as a company. */
  organizationKind?: OrganizationKind;
}
