import { staffingRequestSchema } from '@nawba/shared';
import { proxyMutation } from '@/lib/proxy';

export function POST(request: Request) {
  return proxyMutation(
    request,
    '/api/staffing/simulate',
    'POST',
    staffingRequestSchema,
    (messages) => messages.shifts.loadError,
  );
}
