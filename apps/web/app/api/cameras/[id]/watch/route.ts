import { watchCameraSchema } from '@nawba/shared';
import { mutationById } from '@/lib/proxy';

export const POST = mutationById(
  'POST',
  watchCameraSchema,
  (id) => `/api/cameras/${id}/watch`,
  (messages) => messages.errors.generic,
);
