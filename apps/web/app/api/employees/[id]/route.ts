import { updateEmployeeSchema } from '@nawba/shared';
import { mutationById } from '@/lib/proxy';

export const PATCH = mutationById(
  'PATCH',
  updateEmployeeSchema,
  (id) => `/api/employees/${id}`,
  (messages) => messages.employees.updateError,
);
