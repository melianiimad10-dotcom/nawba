import { previewSwapSchema } from '@nawba/shared';
import { proxyMutation } from '@/lib/proxy';

export function POST(request: Request) {
  return proxyMutation(
    request,
    '/api/swaps/preview',
    'POST',
    previewSwapSchema,
    (messages) => messages.requests.error,
  );
}
