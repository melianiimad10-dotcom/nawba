import { updateDepartmentSchema } from '@nawba/shared';
import { mutationById } from '@/lib/proxy';

export const PATCH = mutationById(
  'PATCH',
  updateDepartmentSchema,
  (id) => `/api/departments/${id}`,
  (messages) => messages.branches.departmentUpdateError,
);
