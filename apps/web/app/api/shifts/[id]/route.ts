import { updateShiftSchema } from '@nawba/shared';
import { mutationById } from '@/lib/proxy';

export const PATCH = mutationById(
  'PATCH',
  updateShiftSchema,
  (id) => `/api/shifts/${id}`,
  (messages) => messages.shifts.updateError,
);
