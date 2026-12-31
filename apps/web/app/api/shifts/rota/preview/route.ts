import { rotaRequestSchema } from '@nawba/shared';
import { proxyMutation } from '@/lib/proxy';

export function POST(request: Request) {
  return proxyMutation(
    request,
    '/api/shifts/rota/preview',
    'POST',
    rotaRequestSchema,
    (messages) => messages.shifts.loadError,
  );
}
