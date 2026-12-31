import { actionPost } from '@/lib/proxy';

export const POST = actionPost(
  'id',
  (id) => `/api/swaps/${id}/cancel`,
  (messages) => messages.requests.error,
);
