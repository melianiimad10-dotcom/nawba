import { decideSwapSchema } from '@nawba/shared';
import { mutationById } from '@/lib/proxy';

export const POST = mutationById(
  'POST',
  decideSwapSchema,
  (id) => `/api/swaps/${id}/decision`,
  (messages) => messages.requests.error,
);
