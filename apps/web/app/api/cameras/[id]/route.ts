import { updateCameraSchema } from '@nawba/shared';
import { mutationById } from '@/lib/proxy';

export const PATCH = mutationById(
  'PATCH',
  updateCameraSchema,
  (id) => `/api/cameras/${id}`,
  (messages) => messages.errors.generic,
);
