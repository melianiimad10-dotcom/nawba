export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  organizationId: string;
  branchId?: string;
  employeeId?: string;
  roles: string[];
  timezone: string;
}
