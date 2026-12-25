export interface AuthUser {
  userId: string;
  organizationId: string;
  branchId?: string;
  employeeId?: string;
  roles: string[];
  /** Signed-in device. Absent on tokens issued before device sessions. */
  sessionId?: string;
}

export interface JwtPayload {
  sub: string;
  organizationId: string;
  branchId?: string;
  employeeId?: string;
  roles: string[];
  tokenVersion?: number;
  sid?: string;
}
