import { markPresentSchema } from '@nawba/shared';
import { proxyMutation } from '@/lib/proxy';

export function POST(request: Request) {
  return proxyMutation(
    request,
    '/api/roll-call/present',
    'POST',
    markPresentSchema,
    (messages) => messages.errors.generic,
  );
}
