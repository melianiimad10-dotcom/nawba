import { setEmployeeStatusSchema } from '@nawba/shared';
import { mutationById } from '@/lib/proxy';

export const POST = mutationById(
  'POST',
  setEmployeeStatusSchema,
  (id) => `/api/employees/${id}/status`,
  (messages) => messages.employees.statusError,
);
