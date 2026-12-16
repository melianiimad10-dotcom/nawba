import { transferEmployeeSchema } from '@nawba/shared';
import { mutationById } from '@/lib/proxy';

export const POST = mutationById(
  'POST',
  transferEmployeeSchema,
  (id) => `/api/employees/${id}/transfer`,
  (messages) => messages.employees.transferError,
);
