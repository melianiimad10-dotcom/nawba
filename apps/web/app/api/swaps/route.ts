import { createSwapSchema } from '@nawba/shared';
import { proxyMutation } from '@/lib/proxy';

export function POST(request: Request) {
  return proxyMutation(
    request,
    '/api/swaps',
    'POST',
    createSwapSchema,
    (messages) => messages.requests.error,
    201,
  );
}
