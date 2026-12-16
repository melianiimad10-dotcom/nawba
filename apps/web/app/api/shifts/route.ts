import { createShiftSchema } from '@nawba/shared';
import { collectionGet, proxyMutation } from '@/lib/proxy';

export const GET = collectionGet('/api/shifts', (messages) => messages.shifts.loadError);

export async function POST(request: Request) {
  return proxyMutation(
    request,
    '/api/shifts',
    'POST',
    createShiftSchema,
    (messages) => messages.shifts.createError,
    201,
  );
}
