export interface AuthUser {
  userId: string;
  organizationId: string;
  branchId?: string;
  employeeId?: string;
  roles: string[];
}

export interface JwtPayload {
  sub: string;
  organizationId: string;
  branchId?: string;
  employeeId?: string;
  roles: string[];
  tokenVersion?: number;
}
