export interface EmployeeListItem {
  id: string;
  employeeNumber: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  jobTitle: string | null;
  employmentType: string;
  status: string;
  branch: { id: string; name: string };
  department: { id: string; name: string } | null;
}

export interface BranchListItem {
  latitude?: number | null;
  longitude?: number | null;
  id: string;
  name: string;
  address: string | null;
}

export interface EmployeeListResponse {
  items: EmployeeListItem[];
  total: number;
  page: number;
  pageSize: number;
}
