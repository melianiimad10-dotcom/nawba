import { applyRotaSchema } from '@nawba/shared';
import { proxyMutation } from '@/lib/proxy';

export function POST(request: Request) {
  return proxyMutation(
    request,
    '/api/shifts/rota/apply',
    'POST',
    applyRotaSchema,
    (messages) => messages.shifts.assignError,
    201,
  );
}
