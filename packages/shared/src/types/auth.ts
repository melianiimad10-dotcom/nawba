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
}
