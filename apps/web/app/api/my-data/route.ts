import { exportMyDataSchema } from '@nawba/shared';
import { proxyMutation } from '@/lib/proxy';

/** A POST answer with `no-store`: neither the browser nor the service worker keeps it. */
export function POST(request: Request) {
  return proxyMutation(
    request,
    '/api/my-data/export',
    'POST',
    exportMyDataSchema,
    (messages) => messages.errors.validation,
  );
}
