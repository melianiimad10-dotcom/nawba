import { answerSwapSchema } from '@nawba/shared';
import { mutationById } from '@/lib/proxy';

export const POST = mutationById(
  'POST',
  answerSwapSchema,
  (id) => `/api/swaps/${id}/answer`,
  (messages) => messages.requests.error,
);
