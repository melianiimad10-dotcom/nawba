import { z } from 'zod';

/** Parts of an employee's file whose opening is recorded. */
export const FILE_SECTIONS = ['profile', 'hr', 'payroll'] as const;
export type FileSection = (typeof FILE_SECTIONS)[number];

/** Opening the same part again within this time adds no line. */
export const FILE_VIEW_WINDOW_MINUTES = 15;

export const fileViewsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});
export type FileViewsQuery = z.infer<typeof fileViewsQuerySchema>;

/** One opening of a file. The employee never receives `viewerName`. */
export interface FileViewDto {
  id: string;
  section: FileSection;
  /** Role of the viewer at that moment. */
  viewerRole: string;
  viewerName: string | null;
  openedAt: string;
}

export interface FileViewPage {
  items: FileViewDto[];
  total: number;
  page: number;
  pageSize: number;
}

/** Register of one employee, for an inquiry by an administrator. */
export interface EmployeeFileViewPage extends FileViewPage {
  employee: { fullName: string; employeeNumber: string };
}
