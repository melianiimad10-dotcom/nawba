import { reviewAlertSchema } from '@nawba/shared';
import { proxyMutation } from '@/lib/proxy';

/** One conclusion per alert: the API answers 409 to a second one. */
export function POST(request: Request) {
  return proxyMutation(
    request,
    '/api/alerts/review',
    'POST',
    reviewAlertSchema,
    (messages) => messages.requests.error,
    201,
  );
}
