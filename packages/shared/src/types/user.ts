export interface UserListItem {
  id: string;
  email: string;
  fullName: string;
  status: string;
  branchId: string | null;
  employeeId: string | null;
  branch: { id: string; name: string } | null;
  employee: {
    id: string;
    fullName: string;
    employeeNumber: string;
  } | null;
  roles: string[];
  lastLoginAt: string | null;
  createdAt: string;
}

export interface UserListResponse {
  items: UserListItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface CreateUserResponse {
  user: UserListItem;
  temporaryPassword?: string;
}

export interface PasswordResetTokenResponse {
  token: string;
  expiresAt: string;
}
