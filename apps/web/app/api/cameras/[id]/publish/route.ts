import { actionPost } from '@/lib/proxy';

export const POST = actionPost(
  'id',
  (id) => `/api/cameras/${id}/publish`,
  (messages) => messages.errors.generic,
);
